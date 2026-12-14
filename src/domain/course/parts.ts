/**
 * The parts of the course *Biblical Truths of God* and their lessons, in order (DECISIONS #163, #165). Kept here,
 * import-free, so the achievements can tell a finished part without loading the lazy content chunk;
 * `src/content/course.test.ts` holds it equal to the content.
 */
export const COURSE_PARTS = [
  { id: 'start', lessons: ['new-birth', 'the-way'] },
  {
    id: 'school',
    lessons: [
      'prayer-father', 'prayer-always', 'prayer-kinds', 'prayer-rhythm', 'prayer-praise', 'prayer-requests',
      'prayer-intercession', 'prayer-listening', 'prayer-word', 'prayer-habit',
    ],
  },
  {
    id: 'heart',
    lessons: [
      'fear-of-god', 'faith-not-religion', 'truth-the-measure', 'repentance', 'discipleship', 'how-god-works',
      'law-and-new-commandment', 'believers-authority', 'power-and-miracles',
    ],
  },
  {
    id: 'exchange',
    lessons: [
      'purpose-of-the-cross', 'condemnation-to-peace', 'suffering-to-healing', 'guilt-to-righteousness', 'death-to-life',
      'curse-to-blessing', 'poverty-to-sufficiency', 'shame-to-glory', 'rejection-to-acceptance', 'separation-to-union',
      'old-to-new-nature',
    ],
  },
  {
    id: 'foundations',
    lessons: [
      'what-a-foundation-is', 'god-is-good', 'problem-and-solution', 'free-by-grace', 'water-baptism', 'the-bible',
      'baptism-in-the-spirit', 'the-church', 'service', 'marriage-and-family', 'money', 'lords-supper', 'unseen-world',
    ],
  },
  { id: 'prayer', lessons: ['word-of-faith', 'prophetic-acts', 'depth-of-prayer', 'guidance-and-signs', 'worship-together'] },
  {
    id: 'love',
    lessons: [
      'many-coloured-god', 'father-who-encourages', 'three-roots', 'forgiveness', 'freedom-and-standard',
      'love-built-on-truth', 'divine-ambivalence', 'four-loves', 'five-ways-of-love', 'temperament', 'hymn-of-love',
      'four-stages-of-love', 'fear-and-anxiety',
    ],
  },
  {
    id: 'identity',
    lessons: [
      'gods-will', 'who-am-i', 'child-of-god', 'bearer-of-peace', 'i-am-holy', 'beloved-and-blessed',
      'naturally-supernatural', 'i-am-the-answer', 'i-am-a-steward', 'i-am-a-priest', 'ambassador-and-light',
      'servant-and-king', 'i-am-human',
    ],
  },
  {
    id: 'grace',
    lessons: [
      'grace-in-the-beginning', 'grace-alone', 'grace-leads-to-repentance', 'free-from-guilt', 'heaven-and-earth',
      'flow-with-grace', 'unbreakable-barrier', 'trust-grace', 'what-next',
    ],
  },
] as const satisfies ReadonlyArray<{ id: string; lessons: readonly string[] }>

export type CoursePartId = (typeof COURSE_PARTS)[number]['id']

export const COURSE_PART_IDS: readonly CoursePartId[] = COURSE_PARTS.map((part) => part.id)
