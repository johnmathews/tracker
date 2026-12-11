import { describe, expect, it } from 'vitest'
import { decimalOnly, digitsOnly, useExerciseForm } from '@/composables/exerciseForm'
import { exercisePlanErrors, hasPlanErrors } from '@/composables/planErrors'

describe('input cleaning', () => {
  it('keeps only digits for reps', () => {
    expect(digitsOnly('1a2.5')).toBe('125')
  })

  it('keeps digits and one decimal point for weight, reading a comma as the point', () => {
    expect(decimalOnly('12')).toBe('12')
    expect(decimalOnly('2,5')).toBe('2.5')
    expect(decimalOnly('1.2.3kg')).toBe('1.23')
    expect(decimalOnly('.5')).toBe('.5')
    expect(decimalOnly('abc')).toBe('')
  })
})

describe('useExerciseForm', () => {
  it('loads an exercise and its notes, reports its plan value without them, and resets', () => {
    const form = useExerciseForm()
    form.load(
      { id: 'kh', name: 'Kettlebell halos', sets: 3, reps: 8, perSide: true, weight: 8, target: 3 },
      '**Ribs down.**',
    )
    // The notes are the item's details, for every week; the dialog saves them apart.
    expect(form.notes.value).toBe('**Ribs down.**')
    expect(form.value()).toEqual({
      name: 'Kettlebell halos',
      sets: 3,
      reps: 8,
      perSide: true,
      weight: 8,
      target: 3,
    })
    expect(form.sets.value).toBe('3')
    // A new exercise: one set of one rep (K104).
    form.load()
    expect(form.notes.value).toBe('')
    expect(form.sets.value).toBe('1')
    expect(form.reps.value).toBe('1')
    expect(form.value()).toStrictEqual({
      name: '',
      sets: 1,
      reps: 1,
      perSide: false,
      weight: undefined,
      target: 3,
    })
  })

  it('loads an exercise saved without sets or reps as it is, not as a new one', () => {
    const form = useExerciseForm()
    form.load({ id: 'wk', name: 'Walk', reps: 0, target: 3 })
    expect(form.sets.value).toBe('')
    expect(form.reps.value).toBe('')
  })

  it('reports a cleared field as left out: no sets, no reps, no weight', () => {
    const form = useExerciseForm()
    form.load()
    form.sets.value = ''
    form.reps.value = ''
    expect(form.value()).toMatchObject({ sets: undefined, reps: 0, weight: undefined })
  })

  it('chooses the measure and the per-side count through its handlers', () => {
    const form = useExerciseForm()
    form.load()
    form.onMeasure('time')
    form.onPerSide(true)
    expect(form.value()).toMatchObject({ reps: 0, duration: 1, perSide: true })
    form.onMeasure('reps')
    expect(form.value()).toMatchObject({ reps: 1, perSide: true })
    expect(form.value()).not.toHaveProperty('duration')
  })

  it('loads a timed exercise as Time and reports seconds as its duration, never reps', () => {
    const form = useExerciseForm()
    form.load({ id: 'pl', name: 'Plank', sets: 3, reps: 0, duration: 45, target: 2 })
    expect(form.measure.value).toBe('time')
    expect(form.amountLabel.value).toBe('Seconds')
    expect(form.reps.value).toBe('45')
    expect(form.value()).toEqual({
      name: 'Plank',
      sets: 3,
      reps: 0,
      duration: 45,
      perSide: false,
      weight: undefined,
      target: 2,
    })
    form.measureChoice.value = 'reps'
    expect(form.amountLabel.value).toBe('Reps')
    expect(form.value()).toMatchObject({ reps: 45 })
    expect(form.value()).not.toHaveProperty('duration')
  })

  it('counts steps as reps under its own word, and sends the measure (K238)', () => {
    const form = useExerciseForm()
    form.load({
      id: 'wl',
      name: 'Walking lunges',
      measure: 'steps',
      sets: 3,
      reps: 20,
      perSide: true,
      target: 2,
    })
    expect(form.measure.value).toBe('steps')
    expect(form.amountLabel.value).toBe('Steps')
    expect(form.run.value).toBe(false)
    expect(form.reps.value).toBe('20')
    expect(form.value()).toEqual({
      name: 'Walking lunges',
      measure: 'steps',
      sets: 3,
      reps: 20,
      perSide: true,
      weight: undefined,
      target: 2,
    })
    // Reps and time send no measure: an item without one reads as reps, or time with a duration.
    form.onMeasure('reps')
    expect(form.value()).not.toHaveProperty('measure')
    form.onMeasure('time')
    expect(form.value()).not.toHaveProperty('measure')
    expect(form.value()).toMatchObject({ reps: 0, duration: 20 })
  })

  it('keeps a typed point in Sets and Reps and asks for a whole number, dropping letters (K269)', () => {
    const form = useExerciseForm()
    form.load()
    const typed = (text: string) => ({ target: { value: text } }) as unknown as Event
    form.onSetsInput(typed('2.5x'))
    form.onRepsInput(typed('1,5'))
    expect([form.sets.value, form.reps.value]).toEqual(['2.5', '1,5'])
    const errors = exercisePlanErrors(form)
    expect(errors.sets).toBe('Enter a whole number.')
    expect(errors.reps).toBe('Enter a whole number.')
    form.onSetsInput(typed('3'))
    expect(exercisePlanErrors(form).sets).toBeUndefined()
  })

  it('has Bodyweight or In kg: In kg sends the number, Bodyweight clears it (K268)', () => {
    const form = useExerciseForm()
    form.load({ id: 'ks', name: 'Swings', sets: 3, reps: 15, weight: 16, target: 3 })
    expect(form.inKg.value).toBe(true)
    expect(form.value().weight).toBe(16)
    form.onWeightMode(false)
    expect([form.inKg.value, form.weight.value, form.value().weight]).toEqual([
      false,
      '',
      undefined,
    ])
    form.onWeightMode(true)
    expect(form.value().weight).toBeUndefined()
    form.weight.value = '12.5'
    expect(form.value().weight).toBe(12.5)
    form.load()
    expect(form.inKg.value).toBe(false)
  })

  it('empties Sets, the amount and Sides on a run, and sends its weight and goal alone (K239)', () => {
    const form = useExerciseForm()
    form.load({ id: 'pu', name: 'Push-ups', sets: 3, reps: 12, perSide: true, target: 4 })
    form.onWeightMode(true)
    form.weight.value = '10'
    form.onMeasure('run')
    expect(form.run.value).toBe(true)
    expect([form.sets.value, form.reps.value, form.perSide.value]).toEqual(['', '', false])
    expect(form.value()).toStrictEqual({
      name: 'Push-ups',
      measure: 'run',
      weight: 10,
      target: 4,
    })
    // No sets or amount, so no message asks for them.
    expect(hasPlanErrors(exercisePlanErrors(form))).toBe(false)
  })

  it('gives back what a run emptied when the measure leaves Run', () => {
    const form = useExerciseForm()
    form.load({ id: 'pu', name: 'Push-ups', sets: 3, reps: 12, perSide: true, target: 4 })
    form.onMeasure('run')
    form.onMeasure('steps')
    expect([form.sets.value, form.reps.value, form.perSide.value]).toEqual(['3', '12', true])
    expect(form.value()).toMatchObject({ measure: 'steps', sets: 3, reps: 12, perSide: true })
  })

  it('starts a run loaded as one at one set of one when it becomes reps (K104)', () => {
    const form = useExerciseForm()
    form.load({ id: 'pr', name: 'Park run', measure: 'run', reps: 0, weight: 8, target: 2 })
    expect(form.measure.value).toBe('run')
    expect(form.run.value).toBe(true)
    expect([form.sets.value, form.reps.value]).toEqual(['', ''])
    expect(form.value()).toStrictEqual({
      name: 'Park run',
      measure: 'run',
      weight: 8,
      target: 2,
    })
    form.onMeasure('reps')
    expect([form.sets.value, form.reps.value, form.perSide.value]).toEqual(['1', '1', false])
    expect(form.value()).toStrictEqual({
      name: 'Park run',
      sets: 1,
      reps: 1,
      perSide: false,
      weight: 8,
      target: 2,
    })
  })

  it('starts an emptied field at one, and forgets a run’s blanks on load', () => {
    const form = useExerciseForm()
    form.load()
    form.sets.value = ''
    form.onMeasure('run')
    form.load({ id: 'pr', name: 'Park run', measure: 'run', reps: 0, target: 2 })
    form.onMeasure('time')
    expect([form.sets.value, form.reps.value]).toEqual(['1', '1'])
    form.load()
    form.sets.value = ''
    form.onMeasure('run')
    form.onMeasure('reps')
    expect([form.sets.value, form.reps.value]).toEqual(['1', '1'])
  })

  it('reads a measure it doesn’t offer as reps, and changes nothing on the same one', () => {
    const form = useExerciseForm()
    form.load({ id: 'pl', name: 'Plank', sets: 3, reps: 0, duration: 45, target: 2 })
    form.onMeasure('time')
    expect(form.reps.value).toBe('45')
    form.onMeasure('swim')
    expect(form.measure.value).toBe('reps')
    expect(form.amountLabel.value).toBe('Reps')
  })
})
