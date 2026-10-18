/**
 * Curriculum-aware subject matching helpers.
 *
 * These deterministic rules safely resolve common aliases. Generic slots such as
 * "second language" are intentionally NOT guessed: they need profile/document
 * evidence or an explicit student confirmation.
 */
export type SubjectMatch = {
  input: string
  canonicalName: string | null
  category: 'language' | 'stem' | 'computing' | 'humanities' | 'arts' | 'other' | 'slot' | 'unknown'
  confidence: 'high' | 'needs_confirmation' | 'unknown'
  reason: string
  needsConfirmation: boolean
}

const normalise = (value: string) => value
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/&/g, ' and ')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim()
  .replace(/\s+/g, ' ')

type SubjectEntry = { canonicalName: string; category: SubjectMatch['category']; aliases: string[] }
const SUBJECTS: SubjectEntry[] = [
  { canonicalName: 'Hindi', category: 'language', aliases: ['hindi', 'second language hindi', '2nd language hindi', 'l2 hindi'] },
  { canonicalName: 'Spanish', category: 'language', aliases: ['spanish', 'second language spanish', '2nd language spanish', 'l2 spanish', 'espanol'] },
  { canonicalName: 'French', category: 'language', aliases: ['french', 'second language french', '2nd language french', 'l2 french', 'francais'] },
  { canonicalName: 'Sanskrit', category: 'language', aliases: ['sanskrit', 'second language sanskrit', '2nd language sanskrit'] },
  { canonicalName: 'German', category: 'language', aliases: ['german', 'second language german', '2nd language german', 'deutsch'] },
  { canonicalName: 'English', category: 'language', aliases: ['english', 'english language', 'first language english', 'language arts'] },
  { canonicalName: 'Artificial Intelligence', category: 'computing', aliases: ['artificial intelligence', 'ai', 'subject ai', 'sixth subject ai', '6th subject ai', 'skill subject ai'] },
  { canonicalName: 'Information Technology', category: 'computing', aliases: ['information technology', 'it', 'subject it', 'information tech'] },
  { canonicalName: 'Computer Science', category: 'computing', aliases: ['computer science', 'cs', 'computing'] },
  { canonicalName: 'Computer Applications', category: 'computing', aliases: ['computer applications', 'computer application'] },
  { canonicalName: 'Multimedia', category: 'arts', aliases: ['multimedia', 'multi media', 'digital media'] },
  { canonicalName: 'Mathematics', category: 'stem', aliases: ['math', 'maths', 'mathematics', 'additional mathematics', 'extended mathematics'] },
  { canonicalName: 'Physics', category: 'stem', aliases: ['physics'] },
  { canonicalName: 'Chemistry', category: 'stem', aliases: ['chemistry'] },
  { canonicalName: 'Biology', category: 'stem', aliases: ['biology', 'bio'] },
  { canonicalName: 'Combined Science', category: 'stem', aliases: ['combined science', 'integrated science', 'general science'] },
  { canonicalName: 'Social Science', category: 'humanities', aliases: ['social science', 'social studies', 'sst'] },
  { canonicalName: 'History', category: 'humanities', aliases: ['history'] },
  { canonicalName: 'Geography', category: 'humanities', aliases: ['geography', 'geo'] },
  { canonicalName: 'Economics', category: 'humanities', aliases: ['economics', 'econ'] },
  { canonicalName: 'Business Studies', category: 'humanities', aliases: ['business studies', 'business'] },
  { canonicalName: 'Physical Education', category: 'other', aliases: ['physical education', 'pe', 'sports science'] },
  { canonicalName: 'Art & Design', category: 'arts', aliases: ['art', 'arts', 'art and design', 'visual arts'] },
]

const SLOT_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /^(second|2nd|third|3rd|first|1st|additional) language( subject)?$/,  label: 'language slot' },
  { pattern: /^(sixth|6th|fifth|5th|additional|optional|elective) subject$/,  label: 'elective subject slot' },
  { pattern: /^(subject|language) ?[1-9]$/,  label: 'numbered subject slot' },
  { pattern: /^(additional|optional|elective) subject$/,  label: 'elective subject slot' },
]

export function identifySubject(raw: string, knownSubjects: string[] = []): SubjectMatch {
  const input = raw.trim()
  const key = normalise(input)
  if (!key) return { input, canonicalName: null, category: 'unknown', confidence: 'unknown', reason: 'No subject name was provided.', needsConfirmation: true }

  // A profile or a syllabus is stronger evidence than a generic slot label.
  const known = knownSubjects.map(name => ({ name, key: normalise(name) }))
  const exactKnown = known.find(item => item.key === key)
  if (exactKnown) {
    const entry = SUBJECTS.find(s => [s.canonicalName, ...s.aliases].some(alias => normalise(alias) === normalise(exactKnown.name)))
    return { input, canonicalName: entry?.canonicalName ?? exactKnown.name, category: entry?.category ?? 'other', confidence: 'high', reason: 'Matches a subject already confirmed in the student profile or syllabus.', needsConfirmation: false }
  }

  if (key === 'ai') {
    const aiConfirmed = known.some(item => ['ai', 'artificial intelligence', 'sixth subject ai', '6th subject ai'].includes(item.key))
    if (!aiConfirmed) return { input, canonicalName: 'Artificial Intelligence', category: 'computing', confidence: 'needs_confirmation', reason: 'AI often means Artificial Intelligence in a school computing/elective context, but confirm it before linking an exam or study plan.', needsConfirmation: true }
  }

  const entry = SUBJECTS.find(s => [s.canonicalName, ...s.aliases].some(alias => normalise(alias) === key))
  if (entry) return { input, canonicalName: entry.canonicalName, category: entry.category, confidence: 'high', reason: `Recognised as ${entry.canonicalName} from a known subject name or alias.`, needsConfirmation: false }

  const slot = SLOT_PATTERNS.find(item => item.pattern.test(key))
  if (slot) return { input, canonicalName: null, category: 'slot', confidence: 'needs_confirmation', reason: `This looks like a ${slot.label}, not a specific subject. Check the curriculum or ask the student which subject it refers to.`, needsConfirmation: true }

  // Never silently treat a partial/ambiguous abbreviation as a certain match.
  const candidates = SUBJECTS.filter(s => [s.canonicalName, ...s.aliases].some(alias => {
    const aliasKey = normalise(alias)
    return aliasKey.length >= 4 && (aliasKey.startsWith(key) || key.startsWith(aliasKey))
  }))
  if (candidates.length === 1) return { input, canonicalName: candidates[0].canonicalName, category: candidates[0].category, confidence: 'needs_confirmation', reason: `Possible match: ${candidates[0].canonicalName}. Confirm before linking it to an exam or plan.`, needsConfirmation: true }

  return { input, canonicalName: null, category: 'unknown', confidence: 'unknown', reason: 'No reliable match found. Keep the original label and ask the student to confirm the subject.', needsConfirmation: true }
}

export type SubjectEvidence = { label: string; source: 'profile' | 'syllabus' | 'datesheet' | 'student'; confidence: number }

/** Resolve a generic slot only when explicit evidence identifies its actual subject. */
export function resolveSubjectSlot(slotLabel: string, evidence: SubjectEvidence[]): SubjectMatch {
  const slot = identifySubject(slotLabel)
  if (slot.category !== 'slot') return slot
  const candidates = evidence.filter(item => item.confidence >= 0.8).map(item => identifySubject(item.label))
    .filter(item => item.canonicalName && !item.needsConfirmation)
  const unique = [...new Map(candidates.map(item => [item.canonicalName, item])).values()]
  if (unique.length === 1) {
    const match = unique[0]
    return { ...match, input: slotLabel, reason: `Resolved from explicit curriculum evidence: ${match.canonicalName}.`, needsConfirmation: false }
  }
  return { ...slot, reason: unique.length > 1 ? 'The available documents point to multiple possible subjects. Ask the student to choose.' : slot.reason }
}
