/**
 * Edge Function: submit-exam
 *
 * The only path through which answers are graded. Three actions:
 *   start    - open an attempt (server assigns attempt number)
 *   grade    - grade ONE answer, store it, return feedback
 *   finalize - recompute the whole attempt in SQL, award XP, update progress
 *
 * The browser never receives the answer key before submitting: the key lives
 * in `exercise_keys`, a table with RLS enabled and no policies. Even the
 * `correct_answer` in the response is produced server-side AFTER submission.
 */
import { adminClient, getCaller, hasActiveDevice } from '../_shared/clients.ts'
import { fail, ok, preflight, readJson } from '../_shared/http.ts'
import { gradeAnswer, type ExerciseRow } from '../_shared/grading.ts'

const EXAM_DURATION_MS = 25 * 60 * 1000

const CODE_STATUS: Record<string, number> = {
  ATTEMPT_NOT_FOUND: 404,
  LESSON_NOT_FOUND: 404,
  NOT_ASSIGNED: 403,
  NO_EXERCISES: 409,
  INVALID_MODULE: 400,
  FORBIDDEN: 403,
  EXAM_EXPIRED: 409,
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight(req)
  if (req.method !== 'POST') return fail(req, 'METHOD_NOT_ALLOWED', 'POST only', 405)

  try {
    const caller = await getCaller(req)
    if (!caller) return fail(req, 'UNAUTHORIZED', 'Требуется вход / 需要登录', 401)
    if (caller.role !== 'student') {
      return fail(req, 'FORBIDDEN', 'Только студент может сдавать задания / 仅学生可提交答案', 403)
    }

    const body = await readJson(req)
    const deviceId = String(req.headers.get('x-device-id') ?? body.device_id ?? '').trim()

    // A rejected third device must not be able to grade or fetch attempts.
    if (!(await hasActiveDevice(caller.user.id, deviceId))) {
      return fail(req, 'DEVICE_REQUIRED', 'Устройство не привязано / 设备未绑定', 403, {
        device_id: deviceId,
      })
    }

    const admin = adminClient()
    const action = String(body.action ?? '')

    // ---------------------------------------------------------------------
    // start
    // ---------------------------------------------------------------------
    if (action === 'start') {
      const lessonId = String(body.lesson_id ?? '')
      const module = String(body.module ?? '')
      if (!lessonId || !module) return fail(req, 'INVALID_REQUEST', 'lesson_id and module are required', 400)

      const { data, error } = await admin.rpc('app_start_attempt', {
        p_student_id: caller.user.id,
        p_lesson_id: lessonId,
        p_module: module,
        p_device_id: deviceId,
      })

      if (error) {
        console.error('app_start_attempt failed', error)
        return fail(req, 'START_FAILED', error.message, 500)
      }
      if (!data?.ok) {
        return fail(
          req,
          data?.code ?? 'START_REJECTED',
          data?.code === 'NOT_ASSIGNED'
            ? 'Курс не назначен / 课程未分配'
            : 'Не удалось начать занятие / 无法开始练习',
          CODE_STATUS[data?.code] ?? 400,
        )
      }

      const startedAt = new Date(data.started_at).getTime()
      const deadlineAt =
        module === 'exam' && Number.isFinite(startedAt)
          ? new Date(startedAt + EXAM_DURATION_MS).toISOString()
          : null
      const { data: attemptRow } = await admin
        .from('exercise_attempts')
        .select('resume_state')
        .eq('id', data.attempt_id)
        .maybeSingle()

      return ok(req, {
        attempt: {
          id: data.attempt_id,
          attempt_no: data.attempt_no,
          total_questions: data.total_questions,
          started_at: data.started_at,
          resumed: Boolean(data.resumed),
        },
        total_questions: data.total_questions,
        resumed: Boolean(data.resumed),
        resume_state: attemptRow?.resume_state ?? {},
        deadline_at: deadlineAt,
      })
    }

    // ---------------------------------------------------------------------
    // grade
    // ---------------------------------------------------------------------
    if (action === 'grade') {
      const attemptId = String(body.attempt_id ?? '')
      const exerciseId = String(body.exercise_id ?? '')
      if (!attemptId || !exerciseId) {
        return fail(req, 'INVALID_REQUEST', 'attempt_id and exercise_id are required', 400)
      }

      const { data: attempt, error: attemptError } = await admin
        .from('exercise_attempts')
        .select('id, student_id, lesson_id, module, status, total_questions, started_at')
        .eq('id', attemptId)
        .maybeSingle()

      if (attemptError) return fail(req, 'QUERY_FAILED', attemptError.message, 500)
      if (!attempt || attempt.student_id !== caller.user.id) {
        return fail(req, 'ATTEMPT_NOT_FOUND', 'Попытка не найдена / 未找到本次练习', 404)
      }
      if (attempt.status !== 'in_progress') {
        return fail(req, 'ATTEMPT_CLOSED', 'Попытка уже завершена / 本次练习已结束', 409)
      }
      if (attempt.module === 'exam' && attempt.started_at) {
        const elapsed = Date.now() - new Date(attempt.started_at).getTime()
        if (elapsed > EXAM_DURATION_MS) {
          return fail(req, 'EXAM_EXPIRED', 'Время экзамена истекло / 考试时间已到', 409)
        }
      }

      const { data: exercise, error: exerciseError } = await admin
        .from('exercises')
        .select('id, lesson_id, module, ordinal, type, prompt, options, media, points')
        .eq('id', exerciseId)
        .eq('lesson_id', attempt.lesson_id)
        .eq('module', attempt.module)
        .eq('is_active', true)
        .maybeSingle()

      if (exerciseError) return fail(req, 'QUERY_FAILED', exerciseError.message, 500)
      if (!exercise) {
        return fail(req, 'EXERCISE_NOT_FOUND', 'Задание не найдено / 未找到题目', 404)
      }

      const { data: key, error: keyError } = await admin
        .from('exercise_keys')
        .select('answer, explanation_ru, explanation_zh, explanation_en')
        .eq('exercise_id', exerciseId)
        .maybeSingle()

      if (keyError) return fail(req, 'QUERY_FAILED', keyError.message, 500)
      if (!key) {
        // A missing key is a content bug: fail loudly instead of silently
        // marking the answer wrong.
        console.error('missing answer key for exercise', exerciseId)
        return fail(req, 'ANSWER_KEY_MISSING', 'Нет ключа ответа / 缺少答案配置', 500)
      }

      // Which learner track asked for this grade (affects option labels and
      // accepted translations, never the correctness of a shared answer key).
      const locale = body.locale === 'en' ? 'en' : 'ru'

      const graded = gradeAnswer(exercise as ExerciseRow, key, body.response ?? {}, locale)

      // Existing row (when the student retries the same task) remembers that
      // the task was already wrong at least once. Such a task never scores in
      // review/exam. Preview is unscored altogether.
      const { data: existingAnswer } = await admin
        .from('exercise_answers')
        .select('ever_wrong')
        .eq('attempt_id', attemptId)
        .eq('exercise_id', exerciseId)
        .maybeSingle()
      const everWrongBefore = existingAnswer?.ever_wrong === true
      const everWrong = everWrongBefore || !graded.isCorrect
      const pointsAwarded =
        graded.isCorrect && attempt.module !== 'preview' && !everWrongBefore
          ? graded.pointsAwarded
          : 0

      const { error: upsertError } = await admin.from('exercise_answers').upsert(
        {
          attempt_id: attemptId,
          exercise_id: exerciseId,
          student_id: caller.user.id,
          submitted_answer: body.response ?? {},
          is_correct: graded.isCorrect,
          ever_wrong: everWrong,
          points_awarded: pointsAwarded,
          feedback: {
            correct_answer: graded.correctAnswer,
            explanation: graded.explanation,
          },
          answered_at: new Date().toISOString(),
        },
        { onConflict: 'attempt_id,exercise_id' },
      )

      if (upsertError) {
        console.error('store answer failed', upsertError)
        return fail(req, 'STORE_FAILED', upsertError.message, 500)
      }

      // Progress counters for the client progress bar.
      const { count: answeredCount } = await admin
        .from('exercise_answers')
        .select('id', { count: 'exact', head: true })
        .eq('attempt_id', attemptId)

      return ok(req, {
        exercise_id: exerciseId,
        is_correct: graded.isCorrect,
        ever_wrong: everWrong,
        points_awarded: pointsAwarded,
        max_points: exercise.points,
        correct_answer: graded.correctAnswer,
        explanation: graded.explanation,
        answered_count: answeredCount ?? 0,
        total_questions: attempt.total_questions,
      })
    }

    // ---------------------------------------------------------------------
    // save-progress: keep a preview/review continuation snapshot
    // ---------------------------------------------------------------------
    if (action === 'save-progress') {
      const attemptId = String(body.attempt_id ?? '')
      if (!attemptId) return fail(req, 'INVALID_REQUEST', 'attempt_id is required', 400)
      const { data: attempt } = await admin
        .from('exercise_attempts')
        .select('id, student_id, module, status')
        .eq('id', attemptId)
        .maybeSingle()
      if (!attempt || attempt.student_id !== caller.user.id) {
        return fail(req, 'ATTEMPT_NOT_FOUND', 'Попытка не найдена / 未找到本次练习', 404)
      }
      if (attempt.status !== 'in_progress') {
        return fail(req, 'ATTEMPT_CLOSED', 'Попытка уже завершена / 本次练习已结束', 409)
      }
      const state = body.state
      if (!state || typeof state !== 'object' || Array.isArray(state)) {
        return fail(req, 'INVALID_STATE', 'Некорректное состояние прогресса / 进度状态无效', 400)
      }
      if (JSON.stringify(state).length > 2_000_000) {
        return fail(req, 'STATE_TOO_LARGE', 'Слишком большое состояние прогресса / 进度状态过大', 413)
      }
      const { error: saveError } = await admin
        .from('exercise_attempts')
        .update({ resume_state: state })
        .eq('id', attemptId)
      if (saveError) {
        console.error('save progress failed', saveError)
        return fail(req, 'SAVE_FAILED', saveError.message, 500)
      }
      return ok(req, { saved: true, attempt_id: attemptId })
    }

    // ---------------------------------------------------------------------
    // discard: owner chooses "No, do not save" (or exits an exam)
    // ---------------------------------------------------------------------
    if (action === 'discard') {
      const attemptId = String(body.attempt_id ?? '')
      if (!attemptId) return fail(req, 'INVALID_REQUEST', 'attempt_id is required', 400)
      const { data: attempt } = await admin
        .from('exercise_attempts')
        .select('id, student_id, status')
        .eq('id', attemptId)
        .maybeSingle()
      if (!attempt || attempt.student_id !== caller.user.id) {
        return fail(req, 'ATTEMPT_NOT_FOUND', 'Попытка не найдена / 未找到本次练习', 404)
      }
      if (attempt.status !== 'in_progress') {
        return fail(req, 'ATTEMPT_CLOSED', 'Попытка уже завершена / 本次练习已结束', 409)
      }
      // Deleting the open attempt also cascades its draft answers. Nothing is
      // finalized, so no score/progress is written and the next visit starts
      // a fresh attempt.
      const { error: deleteError } = await admin
        .from('exercise_attempts')
        .delete()
        .eq('id', attemptId)
        .eq('student_id', caller.user.id)
      if (deleteError) {
        console.error('discard attempt failed', deleteError)
        return fail(req, 'DISCARD_FAILED', deleteError.message, 500)
      }
      return ok(req, { discarded: true, attempt_id: attemptId })
    }

    // ---------------------------------------------------------------------
    // finalize
    // ---------------------------------------------------------------------
    if (action === 'finalize') {
      const attemptId = String(body.attempt_id ?? '')
      if (!attemptId) return fail(req, 'INVALID_REQUEST', 'attempt_id is required', 400)

      const { data: attempt } = await admin
        .from('exercise_attempts')
        .select('student_id')
        .eq('id', attemptId)
        .maybeSingle()

      if (!attempt || attempt.student_id !== caller.user.id) {
        return fail(req, 'ATTEMPT_NOT_FOUND', 'Попытка не найдена / 未找到本次练习', 404)
      }

      const { data, error } = await admin.rpc('app_finalize_attempt', { p_attempt_id: attemptId })
      if (error) {
        console.error('app_finalize_attempt failed', error)
        return fail(req, 'FINALIZE_FAILED', error.message, 500)
      }
      if (!data?.ok) {
        return fail(req, data?.code ?? 'FINALIZE_REJECTED', 'Не удалось завершить / 无法完成', 400)
      }

      return ok(req, {
        attempt_id: data.attempt_id,
        total_questions: data.total_questions,
        correct_count: data.correct_count,
        answered_count: data.answered_count,
        score_pct: data.score_pct,
        xp_earned: data.xp_earned,
        xp_total: data.xp_total,
        streak_days: data.streak_days,
      })
    }

    return fail(req, 'UNKNOWN_ACTION', `Unknown action: ${action}`, 400)
  } catch (err) {
    console.error('submit-exam crashed', err)
    return fail(req, 'INTERNAL_ERROR', err instanceof Error ? err.message : 'Internal error', 500)
  }
})
