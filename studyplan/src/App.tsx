import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity, ArrowRight, Bell, BookOpen, BrainCircuit, CalendarDays, Check, CheckCircle2,
  ChevronDown, Clock3, FileText, Flame, GraduationCap, LayoutDashboard, Leaf, LogIn,
  Menu, MessageCircle, Plus, Settings, ShieldCheck, Sparkles, Target, Timer, Trophy,
  Upload, X, Zap, BarChart3, BookMarked, CircleHelp, LogOut
} from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis } from 'recharts'
import { hasSupabaseConfig, supabase } from './lib/supabase'
import { identifySubject } from './lib/curriculum-intelligence'

type Task = { id: string | number; time: string; subject: string; detail: string; color: string; done: boolean; scheduled_at?: string | null; duration_minutes?: number; completed_at?: string | null; created_at?: string; notes?: string | null }
type Exam = { id: string; title: string; subject: string; exam_date: string; notes?: string | null }
type Reminder = { id: string; title: string; remind_at: string; completed_at?: string | null }
type StudyDocument = { id: string; filename: string; document_type: string; extracted_data: any; reviewed: boolean; created_at?: string }
type StudySession = { id: string; duration_minutes: number; session_date: string; created_at?: string }
type NavItem = { label: string; icon: typeof LayoutDashboard }

const navItems: NavItem[] = [
  { label: 'Dashboard', icon: LayoutDashboard }, { label: 'My Study Plan', icon: CalendarDays },
  { label: 'Subjects', icon: BookOpen }, { label: 'AI Study Coach', icon: BrainCircuit },
  { label: 'Syllabus & Datesheet', icon: FileText }, { label: 'Exam Plans', icon: Target },
  { label: 'Progress', icon: BarChart3 }, { label: 'Reminders & Timers', icon: Bell },
]


function App() {
  const [active, setActive] = useState('Dashboard')
  const [tasks, setTasks] = useState<Task[]>([])
  const [exams, setExams] = useState<Exam[]>([])
  const [reminders, setReminders] = useState<Reminder[]>([])
  const [sessions, setSessions] = useState<StudySession[]>([])
  const [documents, setDocuments] = useState<StudyDocument[]>([])
  const [profile, setProfile] = useState<{grade:string; curriculum:string; second_language:string; sixth_subject:string; daily_goal_minutes:number} | null>(null)
  const [newReminder, setNewReminder] = useState('')
  const [reminderTime, setReminderTime] = useState('')
  const [dailyGoal, setDailyGoal] = useState(90)
  const [planBusy, setPlanBusy] = useState(false)
  const [notifiedReminders, setNotifiedReminders] = useState<string[]>([])
  const timerCompletionHandled = useRef(false)
  const [showAuth, setShowAuth] = useState(false)
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signup')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [grade, setGrade] = useState('10')
  const [curriculum, setCurriculum] = useState('CBSE')
  const [secondLanguage, setSecondLanguage] = useState('')
  const [sixthSubject, setSixthSubject] = useState('')
  const [authMessage, setAuthMessage] = useState('')
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [authBusy, setAuthBusy] = useState(false)
  const [chatInput, setChatInput] = useState('')
  const [chatMessages, setChatMessages] = useState<{role: 'assistant' | 'user'; text: string}[]>([
    { role: 'assistant', text: 'Hi! I’m your study coach. Tell me what you’re working on, or ask me to make a realistic revision plan.' },
  ])
  const [chatBusy, setChatBusy] = useState(false)
  const [timerSeconds, setTimerSeconds] = useState(25 * 60)
  const [timerRunning, setTimerRunning] = useState(false)
  const [timerMode, setTimerMode] = useState<'Focus' | 'Break'>('Focus')
  const [showTaskForm, setShowTaskForm] = useState(false)
  const [newSubject, setNewSubject] = useState('')
  const [newDetail, setNewDetail] = useState('')
  const [toast, setToast] = useState('')
  const [mobileNav, setMobileNav] = useState(false)
  const todayKey = localDateKey(new Date())
  const todayTasks = tasks.filter(t => !t.scheduled_at || localDateKey(new Date(t.scheduled_at)) === todayKey)
  const completed = todayTasks.filter(t => t.done).length
  const percent = Math.round((completed / Math.max(todayTasks.length, 1)) * 100)
  const weeklyProgressData = useMemo(() => Array.from({length:7}, (_,i)=>{ const day=new Date(); day.setHours(0,0,0,0); day.setDate(day.getDate()-(6-i)); const key=`${day.getFullYear()}-${String(day.getMonth()+1).padStart(2,'0')}-${String(day.getDate()).padStart(2,'0')}`; const hours=sessions.filter(x=>x.session_date===key).reduce((sum,x)=>sum+x.duration_minutes/60,0); return {day:day.toLocaleDateString('en-US',{weekday:'short'}),hours:Number(hours.toFixed(1))} }), [sessions])
  const weeklyGoalPercent = Math.min(100, Math.round((weeklyProgressData.reduce((sum,d)=>sum+d.hours,0)*60)/Math.max(dailyGoal*7,1)*100))
  const studyStreak = useMemo(() => { const days=new Set([...sessions.map(x=>new Date(`${x.session_date}T12:00:00`).toDateString()), ...tasks.filter(t=>t.completed_at).map(t=>new Date(t.completed_at as string).toDateString())]); let count=0; const d=new Date(); d.setHours(0,0,0,0); if(!days.has(d.toDateString())) d.setDate(d.getDate()-1); while(days.has(d.toDateString())){count++;d.setDate(d.getDate()-1)} return count },[tasks, sessions])

  useEffect(() => {
    const restoreGuest = () => {
      try {
        setTasks(JSON.parse(localStorage.getItem('studyplan.tasks') || '[]'))
        setExams(JSON.parse(localStorage.getItem('studyplan.exams') || '[]'))
        setReminders(JSON.parse(localStorage.getItem('studyplan.reminders') || '[]'))
        setSessions(JSON.parse(localStorage.getItem('studyplan.sessions') || '[]'))
      } catch { setTasks([]); setExams([]); setReminders([]); setSessions([]) }
    }
    if (!supabase) { restoreGuest(); return }
    supabase.auth.getSession().then(({ data }) => { setUserEmail(data.session?.user.email ?? null); if (data.session?.user) void loadAccountData() })
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user.email ?? null)
      if (session?.user) window.setTimeout(() => void loadAccountData(), 0)
      else { setProfile(null); setDocuments([]); restoreGuest() }
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => { if (!userEmail) { localStorage.setItem('studyplan.tasks', JSON.stringify(tasks)); localStorage.setItem('studyplan.exams', JSON.stringify(exams)); localStorage.setItem('studyplan.reminders', JSON.stringify(reminders)); localStorage.setItem('studyplan.sessions', JSON.stringify(sessions)) } }, [tasks, exams, reminders, sessions, userEmail])

  async function loadAccountData() {
    if (!supabase) return
    const { data: sessionData } = await supabase.auth.getSession()
    const userId = sessionData.session?.user.id
    if (!userId) return
    const [profileResult, taskResult, examResult, reminderResult, docResult, sessionResult] = await Promise.all([
      supabase.from('profiles').select('grade,curriculum,second_language,sixth_subject,daily_goal_minutes').eq('id', userId).maybeSingle(),
      supabase.from('study_tasks').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
      supabase.from('exams').select('*').eq('user_id', userId).order('exam_date', { ascending: true }),
      supabase.from('study_reminders').select('*').eq('user_id', userId).order('remind_at', { ascending: true }),
      supabase.from('study_documents').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
      supabase.from('study_sessions').select('*').eq('user_id', userId).order('session_date', { ascending: true }),
    ])
    if (profileResult.data) { setProfile(profileResult.data as any); setGrade(profileResult.data.grade || '10'); setCurriculum(profileResult.data.curriculum || 'CBSE'); setSecondLanguage(profileResult.data.second_language || ''); setSixthSubject(profileResult.data.sixth_subject || ''); setDailyGoal(profileResult.data.daily_goal_minutes || 90) }
    if (!taskResult.error) setTasks((taskResult.data || []).map((t:any) => ({ id:t.id, time:t.scheduled_at ? new Date(t.scheduled_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}) : 'Any time', subject:t.subject, detail:t.title, color:colorForSubject(t.subject), done:Boolean(t.completed_at), scheduled_at:t.scheduled_at, duration_minutes:t.duration_minutes, completed_at:t.completed_at, created_at:t.created_at, notes:t.notes })))
    if (!examResult.error) setExams((examResult.data || []) as Exam[])
    if (!reminderResult.error) setReminders((reminderResult.data || []) as Reminder[])
    if (!docResult.error) setDocuments((docResult.data || []) as StudyDocument[])
    if (!sessionResult.error) setSessions((sessionResult.data || []) as StudySession[])
  }
  useEffect(() => {
    if (!reminders.length) return
    const checkReminders = () => {
      const now = Date.now()
      const due = reminders.find(r => !r.completed_at && !notifiedReminders.includes(r.id) && new Date(r.remind_at).getTime() <= now && new Date(r.remind_at).getTime() > now - 60000)
      if (due) { setNotifiedReminders(ids=>[...ids,due.id]); setToast(`Reminder: ${due.title}`); if ('Notification' in window && Notification.permission === 'granted') new Notification('StudyPlan reminder', { body: due.title }) }
    }
    checkReminders()
    const id = window.setInterval(checkReminders, 15000)
    return () => window.clearInterval(id)
  }, [userEmail, reminders, notifiedReminders])

  useEffect(() => {
    if (!timerRunning) return
    const id = window.setInterval(() => setTimerSeconds(s => {
      if (s <= 1) { setTimerRunning(false); setToast(`${timerMode} session complete — take a moment to reset.`); if (timerMode === 'Focus' && !timerCompletionHandled.current) { timerCompletionHandled.current = true; void recordFocusSession() } return 0 }
      return s - 1
    }), 1000)
    return () => window.clearInterval(id)
  }, [timerRunning, timerMode])
  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => setToast(''), 3000)
    return () => window.clearTimeout(id)
  }, [toast])

  const timeLabel = useMemo(() => `${String(Math.floor(timerSeconds / 60)).padStart(2, '0')}:${String(timerSeconds % 60).padStart(2, '0')}`, [timerSeconds])
  const greetName = userEmail ? userEmail.split('@')[0] : 'there'
  const nextExam = exams.filter(e => e.exam_date >= new Date().toISOString().slice(0,10)).sort((a,b)=>a.exam_date.localeCompare(b.exam_date))[0]

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault(); setAuthMessage('')
    if (!hasSupabaseConfig || !supabase) { setAuthMessage('Connect your Supabase project using the setup guide to enable real accounts.'); return }
    if (password.length < 8) { setAuthMessage('Use a password with at least 8 characters.'); return }
    setAuthBusy(true)
    const result = authMode === 'signup'
      ? await supabase.auth.signUp({ email: email.trim(), password, options: { data: { display_name: email.trim().split('@')[0], grade, curriculum, second_language: secondLanguage.trim(), sixth_subject: sixthSubject.trim(), onboarding_complete: true } } })
      : await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setAuthBusy(false)
    if (result.error) setAuthMessage(result.error.message)
    else if (authMode === 'signup') setAuthMessage('Check your inbox to confirm your email, then sign in.')
    else { setShowAuth(false); setToast('Signed in successfully.') }
  }
  async function signOut() {
    if (supabase) await supabase.auth.signOut()
    setUserEmail(null); setToast('Signed out.')
  }
  async function sendChat(e: React.FormEvent) {
    e.preventDefault()
    const question = chatInput.trim()
    if (!question || chatBusy) return
    setChatMessages(m => [...m, { role: 'user', text: question }]); setChatInput(''); setChatBusy(true)
    try {
      if (!supabase) throw new Error('Add your Supabase environment variables and sign in to enable the AI coach.')
      const { data } = await supabase.auth.getSession()
      const token = data.session?.access_token
      if (!token) throw new Error('Please sign in to use the AI Study Coach.')
      const response = await fetch('/api/study-coach', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ question, grade, curriculum, secondLanguage, sixthSubject }) })
      const json = await response.json()
      if (!response.ok) throw new Error(json.error || 'The coach could not respond right now.')
      setChatMessages(m => [...m, { role: 'assistant', text: json.answer }])
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Something went wrong.'
      setChatMessages(m => [...m, { role: 'assistant', text: `${msg} For now, you can still explore the dashboard preview.` }])
    } finally { setChatBusy(false) }
  }
  async function addTask(e: React.FormEvent) {
    e.preventDefault(); if (!newSubject.trim()) return
    const subject = newSubject.trim(); const title = newDetail.trim() || 'Study session'
    if (supabase && userEmail) {
      const { data: session } = await supabase.auth.getSession(); const userId = session.session?.user.id
      if (!userId) { setToast('Please sign in again.'); return }
      const { data, error } = await supabase.from('study_tasks').insert({ user_id:userId, subject, title, duration_minutes:25 }).select('*').single()
      if (error) { setToast('Could not save task: ' + error.message); return }
      setTasks(t => [...t, { id:data.id, time:'Any time', subject:data.subject, detail:data.title, color:colorForSubject(data.subject), done:false, duration_minutes:data.duration_minutes, created_at:data.created_at }])
    } else setTasks(t => [...t, { id: `guest-${Date.now()}`, time: 'Any time', subject, detail:title, color: colorForSubject(subject), done:false, created_at:new Date().toISOString(), duration_minutes:25 }])
    setNewSubject(''); setNewDetail(''); setShowTaskForm(false); setToast('Study task saved.')
  }
  async function toggleTask(id: string | number) {
    const target = tasks.find(task => task.id === id); if (!target) return
    const done = !target.done
    setTasks(t => t.map(task => task.id === id ? { ...task, done, completed_at: done ? new Date().toISOString() : null } : task))
    if (supabase && userEmail && typeof id === 'string' && !id.startsWith('guest-')) {
      const { error } = await supabase.from('study_tasks').update({ completed_at: done ? new Date().toISOString() : null }).eq('id', id)
      if (error) { setTasks(t => t.map(task => task.id === id ? { ...task, done: !done, completed_at: target.completed_at || null } : task)); setToast('Could not save task progress.') }
    }
  }
  async function deleteTask(id: string | number) {
    const target = tasks.find(task => task.id === id)
    if (!target) return
    if (!window.confirm(`Delete “${target.detail}” from your study plan?`)) return
    if (supabase && userEmail && typeof id === 'string' && !id.startsWith('guest-')) {
      const { error } = await supabase.from('study_tasks').delete().eq('id', id)
      if (error) { setToast('Could not delete this task.'); return }
    }
    setTasks(current => current.filter(task => task.id !== id))
    setToast('Study task deleted.')
  }

  async function saveReminder(e: React.FormEvent) {
    e.preventDefault(); if (!newReminder.trim() || !reminderTime) return
    const remindAt = new Date(reminderTime).toISOString()
    if (supabase && userEmail) {
      const { data: session } = await supabase.auth.getSession(); const userId = session.session?.user.id
      if (!userId) return
      const { data, error } = await supabase.from('study_reminders').insert({ user_id:userId, title:newReminder.trim(), remind_at:remindAt }).select('*').single()
      if (error) { setToast('Could not save reminder.'); return }
      setReminders(r => [...r, data as Reminder].sort((a,b)=>a.remind_at.localeCompare(b.remind_at)))
    } else setReminders(r => [...r, { id:`guest-${Date.now()}`, title:newReminder.trim(), remind_at:remindAt }].sort((a,b)=>a.remind_at.localeCompare(b.remind_at)))
    setNewReminder(''); setReminderTime(''); if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission(); setToast('Reminder saved. Keep StudyPlan open to receive in-app reminders.')
  }
  async function toggleReminder(reminder: Reminder) {
    const done = !reminder.completed_at
    setReminders(r => r.map(x => x.id === reminder.id ? {...x, completed_at: done ? new Date().toISOString() : null} : x))
    if (supabase && userEmail && !reminder.id.startsWith('guest-')) await supabase.from('study_reminders').update({completed_at: done ? new Date().toISOString() : null}).eq('id', reminder.id)
  }
  function resolveConfirmedSubject(raw: unknown): string | null {
    if (typeof raw !== 'string' || !raw.trim()) return null
    const label = raw.trim()
    const key = label.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
    if (/^(second|2nd|third|3rd|first|1st) language( subject)?$/.test(key)) return secondLanguage.trim() || null
    if (/^(sixth|6th|fifth|5th|additional|optional|elective) subject$/.test(key) || /^subject [1-9]$/.test(key)) return sixthSubject.trim() || null
    const match = identifySubject(label, [secondLanguage, sixthSubject].filter(Boolean))
    if (match.category === 'slot') return null
    return match.canonicalName || label
  }
  async function confirmDocument(doc: StudyDocument) {
    const data = doc.extracted_data || {}
    const validExams = (Array.isArray(data.exams) ? data.exams : []).map((x:any)=>({...x, subject:resolveConfirmedSubject(x.subject)})).filter((x:any) => x.examDate && /^\d{4}-\d{2}-\d{2}$/.test(x.examDate) && x.subject && !x.needsConfirmation)
    const rawChapters = Array.isArray(data.chapters) ? data.chapters : []
    const validChapters = rawChapters.map((x:any)=>({...x, subject:resolveConfirmedSubject(x.subject)})).filter((x:any) => x.subject && x.title)
    const unresolvedSlots = [...(Array.isArray(data.exams)?data.exams:[]), ...rawChapters].filter((x:any)=>x.subject && !resolveConfirmedSubject(x.subject)).length
    if (supabase && userEmail) {
      const { data: session } = await supabase.auth.getSession(); const userId = session.session?.user.id
      if (!userId) return
      if (validExams.length) {
        const { data: existing } = await supabase.from('exams').select('subject,exam_date').eq('user_id', userId)
        const rows = validExams.filter((x:any) => !(existing || []).some((e:any)=>e.subject===x.subject && e.exam_date===x.examDate)).map((x:any)=>({user_id:userId,subject:String(x.subject).slice(0,100),title:String(x.examName || `${x.subject} exam`).slice(0,160),exam_date:x.examDate,notes:String(x.evidence || '').slice(0,1000)}))
        if (rows.length) { const { data: inserted, error } = await supabase.from('exams').insert(rows).select('*'); if (error) {setToast('Could not save exams.');return}; setExams(v=>[...v,...(inserted as Exam[])].sort((a,b)=>a.exam_date.localeCompare(b.exam_date))) }
      }
      if (validChapters.length) {
        const rows = validChapters.map((x:any)=>({user_id:userId,subject:String(x.subject).slice(0,100),title:`Revise: ${String(x.title).slice(0,140)}`,notes:`Generated from ${doc.filename}`,duration_minutes:30}))
        const { data: inserted, error } = await supabase.from('study_tasks').insert(rows).select('*')
        if (error) {setToast('Exams saved, but some study tasks could not be saved.');return}
        setTasks(v=>[...v,...(inserted||[]).map((t:any)=>({id:t.id,time:t.scheduled_at?new Date(t.scheduled_at).toLocaleString([], {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):'Any time',subject:t.subject,detail:t.title,color:colorForSubject(t.subject),done:false,duration_minutes:t.duration_minutes,created_at:t.created_at}))])
      }
      if (!unresolvedSlots) await supabase.from('study_documents').update({reviewed:true}).eq('id',doc.id)
    } else {
      setExams(v=>[...v,...validExams.map((x:any)=>({id:`guest-${Date.now()}-${Math.random()}`,subject:x.subject,title:x.examName || `${x.subject} exam`,exam_date:x.examDate,notes:x.evidence}))])
      setTasks(v=>[...v,...validChapters.map((x:any,i:number)=>({id:`guest-${Date.now()}-${i}`,time:'Any time',subject:x.subject,detail:`Revise: ${x.title}`,color:colorForSubject(x.subject),done:false}))])
    }
    if (!unresolvedSlots) setDocuments(v=>v.map(x=>x.id===doc.id?{...x,reviewed:true}:x)); setToast(`Reviewed ${doc.filename}: added ${validExams.length} exam(s) and ${validChapters.length} topic task(s).${unresolvedSlots ? ` ${unresolvedSlots} ambiguous subject label(s) remain. Confirm the language/elective in Settings, then review again.` : ''}`)
  }
  async function deleteAccount() {
    if (!supabase || !userEmail) { setToast('Sign in to delete your account.'); return }
    if (!window.confirm('Permanently delete your StudyPlan account and all saved study data? This cannot be undone.')) return
    const { data } = await supabase.auth.getSession(); const token = data.session?.access_token
    if (!token) { setToast('Your session expired. Sign in again.'); return }
    const response = await fetch('/api/delete-account', { method:'DELETE', headers:{Authorization:`Bearer ${token}`} })
    const json = await response.json().catch(()=>({}))
    if (!response.ok) { setToast(json.error || 'Could not delete your account.'); return }
    await supabase.auth.signOut(); setTasks([]); setExams([]); setReminders([]); setSessions([]); setDocuments([]); setProfile(null); setToast('Your account and saved study data were deleted.')
  }

  async function deleteDocumentRecords() {
    if (!supabase || !userEmail) { setToast('Sign in to manage your saved records.'); return }
    const { data } = await supabase.auth.getSession(); const uid = data.session?.user.id
    if (!uid) return
    const { error } = await supabase.from('study_documents').delete().eq('user_id', uid)
    if (error) { setToast('Could not delete document records.'); return }
    setDocuments([]); setToast('Document records deleted.')
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault(); if (!supabase || !userEmail) { setToast('Sign in to save your profile across devices.'); return }
    const { data } = await supabase.auth.getSession(); const userId = data.session?.user.id
    if (!userId) return
    const { error } = await supabase.from('profiles').upsert({id:userId,grade,curriculum,second_language:secondLanguage.trim()||null,sixth_subject:sixthSubject.trim()||null,daily_goal_minutes:dailyGoal,onboarding_complete:true,updated_at:new Date().toISOString()})
    if (error) setToast('Could not save profile: ' + error.message); else { setProfile({grade,curriculum,second_language:secondLanguage,sixth_subject:sixthSubject,daily_goal_minutes:dailyGoal}); setToast('Learning profile saved.') }
  }
  async function recordFocusSession() {
    const today = new Date(); const sessionDate = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`
    if (supabase && userEmail) {
      const { data } = await supabase.auth.getSession(); const userId = data.session?.user.id
      if (!userId) return
      const { data: row, error } = await supabase.from('study_sessions').insert({ user_id:userId, duration_minutes:25, session_date:sessionDate }).select('*').single()
      if (!error && row) setSessions(v=>[...v,row as StudySession])
      else setToast('Timer finished, but the session could not be saved.')
    } else setSessions(v=>[...v,{id:`guest-${Date.now()}`,duration_minutes:25,session_date:sessionDate,created_at:new Date().toISOString()}])
  }

  function setTimer(mode: 'Focus' | 'Break') { timerCompletionHandled.current = false; setTimerMode(mode); setTimerSeconds(mode === 'Focus' ? 25 * 60 : 5 * 60); setTimerRunning(false) }
  function toggleTimer() { if (timerRunning) { setTimerRunning(false); return } if (timerSeconds <= 0) setTimer(timerMode); timerCompletionHandled.current = false; setTimerRunning(true) }
  async function generateExamPlan() {
    if (!supabase || !userEmail) { setToast('Sign in and connect Supabase to generate and save a personal exam plan.'); setShowAuth(true); return }
    if (!exams.length) { setToast('Add and review your exam datesheet first.'); setActive('Syllabus & Datesheet'); return }
    setPlanBusy(true)
    try {
      const { data } = await supabase.auth.getSession(); const token = data.session?.access_token
      const response = await fetch('/api/generate-plan', { method:'POST', headers:{'Content-Type':'application/json', Authorization:`Bearer ${token}`}, body:JSON.stringify({dailyGoalMinutes:dailyGoal}) })
      const json = await response.json(); if (!response.ok) throw new Error(json.error || 'Could not generate a plan.')
      const { data: session } = await supabase.auth.getSession(); const userId = session.session?.user.id
      const candidates = (json.tasks || []).filter((t:any)=>t.subject && t.title && t.scheduled_at).map((t:any)=>({user_id:userId,subject:String(t.subject).slice(0,100),title:String(t.title).slice(0,180),notes:`AI exam plan${t.notes ? ` · ${String(t.notes).slice(0,900)}` : ''}`.slice(0,1000),scheduled_at:new Date(t.scheduled_at).toISOString(),duration_minutes:Math.min(90,Math.max(15,Number(t.duration_minutes)||30))}))
      if (!candidates.length) throw new Error('The AI did not return any valid study sessions. Check your syllabus and exam dates, then try again.')
      const existingKeys = new Set(tasks.map(t => `${t.subject.toLowerCase()}|${t.detail.toLowerCase()}|${t.scheduled_at || ''}`))
      const rows = candidates.filter((t:any) => !existingKeys.has(`${t.subject.toLowerCase()}|${t.title.toLowerCase()}|${t.scheduled_at}`))
      if (!rows.length) throw new Error('These study sessions are already saved. Update your exams or complete existing tasks before generating another plan.')
      const { data: inserted, error } = await supabase.from('study_tasks').insert(rows).select('*'); if (error) throw new Error('The plan was generated but could not be saved. Check your Supabase schema and permissions.')
      setTasks(t=>[...t,...(inserted||[]).map((x:any)=>({id:x.id,time:x.scheduled_at?new Date(x.scheduled_at).toLocaleString([], {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):'Any time',subject:x.subject,detail:x.title,color:colorForSubject(x.subject),done:false,scheduled_at:x.scheduled_at,duration_minutes:x.duration_minutes,created_at:x.created_at,notes:x.notes}))])
      setToast(`Exam plan saved with ${rows.length} new study sessions.`); setActive('My Study Plan')
    } catch(e) { setToast(e instanceof Error ? e.message : 'Could not generate the exam plan.') } finally { setPlanBusy(false) }
  }
  async function uploadFile(file?: File) {
    if (!file) return
    const allowed = ['application/pdf', 'image/png', 'image/jpeg', 'text/plain', 'text/csv']
    if (!allowed.includes(file.type)) { setToast('Choose a PDF, PNG, JPG, TXT, or CSV file.'); return }
    if (file.size > 3 * 1024 * 1024) { setToast('Please choose a file smaller than 3 MB.'); return }
    if (!supabase) { setToast('Connect Supabase and sign in to analyse documents securely.'); return }
    setToast(`Reading “${file.name}”…`)
    try {
      const { data } = await supabase.auth.getSession()
      const token = data.session?.access_token
      if (!token) { setToast('Please sign in before uploading a document.'); setShowAuth(true); return }
      const dataUrl = await fileToDataUrl(file)
      const response = await fetch('/api/parse-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ name: file.name, mimeType: file.type, dataUrl }),
      })
      const json = await response.json()
      if (!response.ok) throw new Error(json.error || 'Document analysis failed.')
      const result = json.result || {}
      const subjectCount = Array.isArray(result.subjects) ? result.subjects.length : 0
      const chapterCount = Array.isArray(result.chapters) ? result.chapters.length : 0
      const examCount = Array.isArray(result.exams) ? result.exams.length : 0
      const questions = Array.isArray(result.questions) ? result.questions : []
      const needsReview = Array.isArray(result.subjects) && result.subjects.some((subject: { confidence?: number; slot?: boolean }) => subject.slot || (subject.confidence ?? 0) < 0.8)
      const summary = `${file.name}: found ${subjectCount} subjects, ${chapterCount} topics, and ${examCount} exams.${needsReview ? ' Some subject labels need your confirmation.' : ''}${questions.length ? ` Questions: ${questions.slice(0, 2).join(' ')}` : ''}`
      const { data: savedDocs } = await supabase.from('study_documents').select('*').eq('filename', file.name).order('created_at', {ascending:false}).limit(1)
      if (savedDocs?.[0]) setDocuments(d => [savedDocs[0] as StudyDocument, ...d.filter(x => x.id !== savedDocs[0].id)])
      setChatMessages(m => [...m, { role: 'assistant', text: `Document analysis for ${file.name}:\n${summary}\n\nReview the extracted details in Syllabus & Datesheet before adding them to your saved plan.` }])
      setActive('Syllabus & Datesheet')
      setToast(`Analysis complete — ${subjectCount} subjects, ${examCount} exams found.`)
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Could not analyse this document.')
    }
  }

  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
      <div className="brand"><div className="brand-mark"><BookOpen size={25} strokeWidth={2.5} /></div><div><div className="brand-name">Study<span>Plan</span></div><div className="brand-tag">Learn · Plan · Achieve</div></div><button className="mobile-close icon-button" onClick={() => setMobileNav(false)} aria-label="Close menu"><X size={19}/></button></div>
      <div className="nav-label">WORKSPACE</div>
      <nav className="side-nav">{navItems.map(item => { const Icon = item.icon; return <button key={item.label} className={`nav-item ${active === item.label ? 'active' : ''}`} onClick={() => { setActive(item.label); setMobileNav(false) }}><Icon size={18}/><span>{item.label}</span>{item.label === 'AI Study Coach' && <span className="nav-new">AI</span>}</button> })}</nav>
      <div className="sidebar-bottom"><div className="focus-card"><div className="focus-orb"><Sparkles size={17}/></div><p className="focus-title">Make space to focus.</p><p className="focus-copy">Small, consistent sessions add up to real progress.</p><button onClick={() => { setActive('Reminders & Timers'); setMobileNav(false) }}>Start a focus session <ArrowRight size={14}/></button></div><button className="nav-item settings-link" onClick={() => { setActive('Settings'); setMobileNav(false) }}><Settings size={18}/><span>Settings</span></button><div className="sidebar-foot"><ShieldCheck size={13}/> Your study space, your pace.</div></div>
    </aside>
    {mobileNav && <button className="mobile-scrim" onClick={() => setMobileNav(false)} aria-label="Close navigation"/>}
    <main className="main-area">
      <header className="topbar"><button className="icon-button mobile-menu" onClick={() => setMobileNav(true)} aria-label="Open menu"><Menu size={21}/></button><div className="breadcrumb">Workspace <span>/</span> <b>{active}</b></div><div className="top-actions"><div className="today-date"><CalendarDays size={15}/> <span>{new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</span></div><button className="icon-button notification-button" onClick={() => setToast('You’re all caught up on reminders.')} aria-label="Notifications"><Bell size={18}/><i/></button><button className="profile-button" onClick={() => userEmail ? signOut() : (setShowAuth(true), setAuthMode('signup'))}><span className="avatar">{userEmail ? userEmail[0].toUpperCase() : 'S'}</span><span className="profile-label">{userEmail ? 'Account' : 'Guest'}</span><ChevronDown size={14}/></button></div></header>
      <div className="page-content">
        <section className="welcome-banner"><div className="welcome-copy"><div className="eyebrow"><span className="eyebrow-dot"/> YOUR PERSONAL STUDY SPACE</div><h1>{active === 'Dashboard' ? `Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}, ${greetName}!` : active}<span className="wave">{active === 'Dashboard' ? ' ✦' : ''}</span></h1><p>{active === 'Dashboard' ? 'A clear plan makes the next step easier. Let’s make today count.' : pageDescription(active)}</p></div><div className="banner-art" aria-hidden="true"><div className="art-sun"/><div className="art-mountain mountain-back"/><div className="art-mountain mountain-front"/><div className="art-sparkle sparkle-one">✦</div><div className="art-sparkle sparkle-two">✧</div></div><div className="banner-status"><span className="status-dot"/> YOUR PACE, YOUR PROGRESS</div></section>

        {active === 'Dashboard' ? <>
          <section className="stats-grid">
            <div className="stat-card stat-goal"><div className="stat-top"><span className="stat-icon"><Target size={20}/></span><span className="stat-kicker">TODAY’S GOAL</span><span className="stat-menu">•••</span></div><div className="stat-value">{completed}<small> / {todayTasks.length} tasks</small></div><div className="progress-track"><div className="progress-fill fill-teal" style={{ width: `${percent}%` }}/></div><div className="stat-foot"><span>{percent}% completed</span><span className="positive"><Activity size={13}/> Keep going</span></div></div>
            <div className="stat-card"><div className="stat-top"><span className="stat-icon icon-amber"><Flame size={20}/></span><span className="stat-kicker">STUDY STREAK</span></div><div className="stat-value">{studyStreak} <small>days</small></div><div className="streak-dots">{weeklyProgressData.map((d,i)=><div className={`streak-day ${d.hours ? 'streak-done' : ''}`} key={d.day}><span>{d.day.slice(0,1)}</span><i>{d.hours ? <Check size={11}/> : ''}</i></div>)}</div><div className="stat-foot"><span>Based on completed study tasks.</span></div></div>
            <div className="stat-card"><div className="stat-top"><span className="stat-icon icon-purple"><Trophy size={20}/></span><span className="stat-kicker">OVERALL PROGRESS</span></div><div className="stat-value">{percent}<small>%</small></div><div className="mini-bars"><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/></div><div className="stat-foot"><span>Tasks completed</span><span className="positive">{completed} complete</span></div></div>
            <div className="stat-card exam-stat"><div className="stat-top"><span className="stat-icon icon-blue"><CalendarDays size={19}/></span><span className="stat-kicker">NEXT EXAM</span></div><div className="exam-name">{nextExam?.subject || 'Your next milestone'}</div><div className="exam-date">{nextExam ? new Date(`${nextExam.exam_date}T12:00:00`).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}) : 'Add your exam datesheet'}</div><button className="text-link" onClick={() => setActive(nextExam ? 'Exam Plans' : 'Syllabus & Datesheet')}>{nextExam ? nextExam.title : 'Set up exam dates'} <ArrowRight size={13}/></button><div className="exam-accent"/></div>
          </section>

          <div className="dashboard-grid">
            <section className="panel schedule-panel"><div className="panel-heading"><div><div className="panel-title"><span className="heading-icon heading-blue"><CalendarDays size={17}/></span>Today’s schedule</div><p className="panel-subtitle">One session at a time. You’ve got this.</p></div><button className="text-link" onClick={() => setActive('My Study Plan')}>Full plan <ArrowRight size={14}/></button></div>
              <div className="schedule-list">{todayTasks.map((task) => <div className={`schedule-row ${task.done ? 'task-done' : ''}`} key={task.id}><div className="timeline"><i className={`timeline-dot dot-${task.color}`}/><span className="timeline-line"/></div><div className="task-time">{task.time}</div><div className={`subject-icon subject-${task.color}`}>{task.subject === 'Mathematics' ? '∑' : task.subject === 'Physics' ? '◈' : task.subject === 'English' ? <BookOpen size={17}/> : task.subject === 'Chemistry' ? '⚗' : task.subject === 'Break' ? <Leaf size={17}/> : <GraduationCap size={17}/>}</div><div className="task-copy"><div className="task-subject">{task.subject}</div><div className="task-detail">{task.detail}</div></div><button className={`task-check ${task.done ? 'checked' : ''}`} onClick={() => toggleTask(task.id)} aria-label={task.done ? 'Mark incomplete' : 'Mark complete'}>{task.done && <Check size={13}/>}</button></div>)}</div>
              <button className="add-task-button" onClick={() => setShowTaskForm(true)}><Plus size={16}/> Add a study task</button>
            </section>

            <section className="panel progress-panel"><div className="panel-heading"><div><div className="panel-title"><span className="heading-icon heading-green"><Activity size={17}/></span>Your progress</div><p className="panel-subtitle">Completed focus timer sessions.</p></div><button className="icon-button small-icon" onClick={() => setActive('Progress')} aria-label="View progress"><ArrowRight size={16}/></button></div><div className="chart-summary"><div className="chart-score"><div className="score-number">{weeklyGoalPercent}<span>%</span></div><span>weekly goal</span></div><div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={weeklyProgressData} margin={{ top: 6, right: 3, left: 0, bottom: 0 }}><defs><linearGradient id="progressFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#6c72f8" stopOpacity={0.26}/><stop offset="95%" stopColor="#6c72f8" stopOpacity={0.01}/></linearGradient></defs><CartesianGrid vertical={false} stroke="#edf0fa" strokeDasharray="3 4"/><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#9099b2', fontSize: 10 }}/><Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e7eaf6', fontSize: 12 }} formatter={(v) => [`${v} hrs`, 'Study time']}/><Area type="monotone" dataKey="hours" stroke="#6b70f5" strokeWidth={2.5} fill="url(#progressFill)" activeDot={{ r: 4, fill: '#6b70f5' }}/></AreaChart></ResponsiveContainer></div></div><div className="subject-progress-list">{Array.from(new Set<string>(tasks.map(t=>t.subject))).slice(0,4).map(name=>{const rows=tasks.filter(t=>t.subject===name);const pct=Math.round(rows.filter(t=>t.done).length/Math.max(rows.length,1)*100);return <div className="subject-progress" key={name}><span className={`legend-dot ${colorForSubject(name)}`}/><span>{name}</span><div className="tiny-progress"><i style={{width:`${pct}%`}}/></div><b>{pct}%</b></div>})}</div><button className="panel-bottom-link" onClick={() => setActive('Progress')}>See detailed report <ArrowRight size={13}/></button></section>

            <section className="panel exam-plan-panel"><div className="panel-heading"><div><div className="panel-title"><span className="heading-icon heading-violet"><Sparkles size={17}/></span>Exam preparation</div><p className="panel-subtitle">A plan shaped around your syllabus.</p></div><span className="soft-pill">AI ASSISTED</span></div><div className="plan-card"><div className="plan-card-icon"><BookMarked size={23}/></div><div className="plan-card-copy"><span className="plan-eyebrow">YOUR NEXT BIG GOAL</span><h3>Build your exam plan</h3><p>Upload your syllabus and datesheet to turn topics into a manageable day-by-day plan.</p><button className="primary-button" onClick={() => setActive('Syllabus & Datesheet')}>Create my plan <ArrowRight size={15}/></button></div><div className="plan-deco deco-one"/><div className="plan-deco deco-two"/></div></section>

            <section className="panel upcoming-panel"><div className="panel-heading"><div><div className="panel-title"><span className="heading-icon heading-amber"><CalendarDays size={17}/></span>Upcoming milestones</div><p className="panel-subtitle">Keep the important dates in sight.</p></div><button className="text-link" onClick={() => setActive('Exam Plans')}>View all <ArrowRight size={13}/></button></div>{nextExam ? <div className="milestone-empty"><div className="empty-icon"><CalendarDays size={21}/></div><div><b>{nextExam.title}</b><p>{nextExam.subject} · {new Date(`${nextExam.exam_date}T12:00:00`).toLocaleDateString()}</p></div></div> : <div className="milestone-empty"><div className="empty-icon"><CalendarDays size={21}/></div><div><b>No exam dates yet</b><p>Add your datesheet to see exams and revision checkpoints here.</p></div></div>}<button className="outline-button" onClick={() => setActive('Syllabus & Datesheet')}><Upload size={15}/> Upload datesheet</button></section>
          </div>

          <div className="lower-grid"><section className="panel coach-panel"><div className="coach-top"><div className="coach-avatar"><BrainCircuit size={22}/></div><div><div className="panel-title">AI Study Coach</div><p className="panel-subtitle">A thinking partner for your study goals.</p></div><span className="online-status"><i/> READY</span></div><div className="coach-message"><div className="coach-message-mark"><Sparkles size={14}/></div><p>What would make studying easier today? I can explain a topic, help with homework, or build a revision plan around your time.</p></div><div className="prompt-chips"><button onClick={() => {setActive('AI Study Coach');setChatInput('Explain a difficult topic simply.')}}>Explain a topic</button><button onClick={() => {setActive('AI Study Coach');setChatInput('Help me make a revision plan.')}}>Make a revision plan</button><button onClick={() => {setActive('AI Study Coach');setChatInput('Quiz me on what I studied.')}}>Quiz me</button></div><button className="coach-open" onClick={() => setActive('AI Study Coach')}>Open study coach <ArrowRight size={15}/></button></section>
          <section className="panel quick-panel"><div className="panel-heading"><div><div className="panel-title">Quick tools</div><p className="panel-subtitle">Small actions, less friction.</p></div><Zap size={17} className="muted-icon"/></div><div className="quick-tools"><button onClick={() => setShowTaskForm(true)}><span className="quick-icon quick-blue"><Plus size={19}/></span><span>Add a task</span></button><button onClick={() => setActive('Reminders & Timers')}><span className="quick-icon quick-violet"><Timer size={19}/></span><span>Focus timer</span></button><label className="quick-upload"><input type="file" accept=".pdf,.png,.jpg,.jpeg,.txt,.csv" onChange={e => uploadFile(e.target.files?.[0])}/><span className="quick-icon quick-green"><Upload size={18}/></span><span>Upload syllabus</span></label><button onClick={() => setActive('Progress')}><span className="quick-icon quick-amber"><BarChart3 size={19}/></span><span>View reports</span></button></div></section>
          <section className="quote-panel"><div className="quote-sparkle">✦</div><span className="quote-label">A NOTE TO SELF</span><p>Progress isn’t always loud. Sometimes it’s simply showing up again.</p><div className="quote-line"/><span className="quote-small">One focused session at a time.</span></section></div>
        </> : renderOtherPage(active, { setActive, setShowTaskForm, setTimer, toggleTimer, timerMode, timerRunning, setTimerRunning, timerSeconds, timeLabel, chatMessages, chatInput, setChatInput, sendChat, chatBusy, setToast, uploadFile, tasks, deleteTask, exams, reminders, documents, weeklyProgressData, confirmDocument, generateExamPlan, planBusy, saveReminder, newReminder, setNewReminder, reminderTime, setReminderTime, toggleReminder, profile, deleteDocumentRecords, deleteAccount, grade, setGrade, curriculum, setCurriculum, secondLanguage, setSecondLanguage, sixthSubject, setSixthSubject, dailyGoal, setDailyGoal, saveProfile })}
        <footer className="page-footer"><span>© {new Date().getFullYear()} StudyPlan</span><span>Designed for focus, built for progress.</span><button onClick={() => setToast('Support and feedback options will be available soon.')}><CircleHelp size={13}/> Help & feedback</button></footer>
      </div>
    </main>

    {showTaskForm && <div className="modal-backdrop" onClick={() => setShowTaskForm(false)}><section className="modal-card" onClick={e => e.stopPropagation()}><div className="modal-head"><div><span className="modal-eyebrow">MAKE A LITTLE PROGRESS</span><h2>Add a study task</h2></div><button className="icon-button" onClick={() => setShowTaskForm(false)} aria-label="Close"><X size={18}/></button></div><form onSubmit={addTask} className="modal-form"><label>Subject or task<input autoFocus value={newSubject} onChange={e => setNewSubject(e.target.value)} placeholder="e.g. Algebra practice" required maxLength={80}/></label><label>What will you work on?<input value={newDetail} onChange={e => setNewDetail(e.target.value)} placeholder="e.g. Exercises 3–5" maxLength={120}/></label><div className="modal-actions"><button type="button" className="outline-button" onClick={() => setShowTaskForm(false)}>Cancel</button><button type="submit" className="primary-button">Add task <ArrowRight size={15}/></button></div></form></section></div>}
    {showAuth && <div className="modal-backdrop" onClick={() => setShowAuth(false)}><section className="modal-card auth-card" onClick={e => e.stopPropagation()}><div className="modal-head"><div><span className="modal-eyebrow">YOUR SPACE, SAVED</span><h2>{authMode === 'signup' ? 'Create your account' : 'Welcome back'}</h2><p className="auth-description">Save your study plans and keep your progress across devices.</p></div><button className="icon-button" onClick={() => setShowAuth(false)} aria-label="Close"><X size={18}/></button></div><form className="modal-form" onSubmit={handleAuth}>{authMode === 'signup' && <><label>Grade / year<select value={grade} onChange={e => setGrade(e.target.value)}><option value="6">Grade 6</option><option value="7">Grade 7</option><option value="8">Grade 8</option><option value="9">Grade 9</option><option value="10">Grade 10</option><option value="11">Grade 11</option><option value="12">Grade 12</option><option value="Other">Other</option></select></label><label>Curriculum<select value={curriculum} onChange={e => setCurriculum(e.target.value)}><option>CBSE</option><option>ICSE</option><option>IGCSE</option><option>Cambridge International</option><option>State Board</option><option>Other</option></select></label><label>Second language <span className="field-hint">Optional — identify the actual subject</span><select value={secondLanguage} onChange={e => setSecondLanguage(e.target.value)}><option value="">I’ll set this later</option><option>Hindi</option><option>Spanish</option><option>French</option><option>Sanskrit</option><option>German</option><option>Other / not listed</option></select></label><label>Sixth / elective subject <span className="field-hint">Optional — e.g. AI or Multimedia</span><input value={sixthSubject} onChange={e => setSixthSubject(e.target.value)} placeholder="Artificial Intelligence, Multimedia…" maxLength={80}/></label></>}<label>Email address<input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" required autoComplete="email"/></label><label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 8 characters" minLength={8} required autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}/></label>{authMessage && <p className="form-message">{authMessage}</p>}<button className="primary-button full-button" type="submit" disabled={authBusy}>{authBusy ? 'Please wait…' : authMode === 'signup' ? 'Create account' : 'Sign in'} <ArrowRight size={15}/></button></form><div className="auth-switch">{authMode === 'signup' ? 'Already have an account?' : 'New to StudyPlan?'} <button onClick={() => {setAuthMode(authMode === 'signup' ? 'signin' : 'signup');setAuthMessage('')}}>{authMode === 'signup' ? 'Sign in' : 'Create an account'}</button></div>{!hasSupabaseConfig && <div className="setup-note"><ShieldCheck size={15}/> Account features activate once Supabase is connected.</div>}</section></div>}
    {toast && <div className="toast"><CheckCircle2 size={17}/>{toast}<button onClick={() => setToast('')} aria-label="Dismiss"><X size={14}/></button></div>}
  </div>
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read this file.'))
    reader.onerror = () => reject(new Error('Could not read this file.'))
    reader.readAsDataURL(file)
  })
}

function localDateKey(date: Date): string { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}` }

function colorForSubject(subject: string): string { const s = subject.toLowerCase(); if (/math|algebra|geometry/.test(s)) return 'blue'; if (/physics|computer|artificial intelligence|\bai\b|technology|it/.test(s)) return 'violet'; if (/chem|science/.test(s)) return 'orange'; if (/bio|environment/.test(s)) return 'green'; if (/english|language|hindi|french|spanish|sanskrit|german/.test(s)) return 'pink'; return 'teal' }

function pageDescription(page: string) {
  const descriptions: Record<string, string> = {
    'My Study Plan': 'A realistic rhythm for your day, built around your priorities.', 'Subjects': 'Keep topics, notes, and revision progress organised.',
    'AI Study Coach': 'Ask questions, unpack tricky concepts, and plan your next move.', 'Syllabus & Datesheet': 'Bring your syllabus and exam dates together in one place.',
    'Exam Plans': 'Break big exam goals into smaller, manageable sessions.', 'Progress': 'See what is working and where your time is going.',
    'Reminders & Timers': 'Protect your attention with gentle reminders and focused sessions.', 'Settings': 'Make StudyPlan work the way you learn.',
  }
  return descriptions[page] || 'A clear plan makes the next step easier.'
}

type OtherProps = {
  setActive: (v: string) => void; setShowTaskForm: (v: boolean) => void; setTimer: (v: 'Focus'|'Break') => void; toggleTimer: () => void;
  timerMode: 'Focus'|'Break'; timerRunning: boolean; setTimerRunning: (v: boolean) => void; timerSeconds: number; timeLabel: string;
  chatMessages: {role:'assistant'|'user';text:string}[]; chatInput: string; setChatInput: (v:string)=>void; sendChat: (e: React.FormEvent)=>void;
  chatBusy: boolean; setToast: (v:string)=>void; uploadFile: (file?:File)=>void; tasks:Task[]; deleteTask:(id:string|number)=>void; exams:Exam[]; reminders:Reminder[]; documents:StudyDocument[]; weeklyProgressData:{day:string;hours:number}[]; confirmDocument:(doc:StudyDocument)=>void; generateExamPlan:()=>void; planBusy:boolean; saveReminder:(e:React.FormEvent)=>void; newReminder:string; setNewReminder:(v:string)=>void; reminderTime:string; setReminderTime:(v:string)=>void; toggleReminder:(r:Reminder)=>void; profile:{grade:string;curriculum:string;second_language:string;sixth_subject:string;daily_goal_minutes:number}|null; deleteDocumentRecords:()=>void; deleteAccount:()=>void; grade:string; setGrade:(v:string)=>void; curriculum:string; setCurriculum:(v:string)=>void; secondLanguage:string; setSecondLanguage:(v:string)=>void; sixthSubject:string; setSixthSubject:(v:string)=>void; dailyGoal:number; setDailyGoal:(v:number)=>void; saveProfile:(e:React.FormEvent)=>void;
}
function renderOtherPage(page: string, p: OtherProps) {
  if (page === 'AI Study Coach') return <div className="single-page-grid"><section className="panel chat-full"><div className="chat-page-head"><div className="coach-avatar"><BrainCircuit size={22}/></div><div><div className="panel-title">StudyPlan Coach</div><p className="panel-subtitle">Clear explanations. Practical plans. No judgement.</p></div><span className="soft-pill">GROQ AI</span></div><div className="chat-conversation">{p.chatMessages.map((m,i)=><div key={i} className={`chat-bubble ${m.role}`}><div className="bubble-label">{m.role === 'assistant' ? 'STUDY COACH' : 'YOU'}</div><p>{m.text}</p></div>)}{p.chatBusy && <div className="chat-bubble assistant"><div className="bubble-label">STUDY COACH</div><p className="typing"><i/><i/><i/></p></div>}</div><form className="chat-compose" onSubmit={p.sendChat}><input value={p.chatInput} onChange={e=>p.setChatInput(e.target.value)} placeholder="Ask a question or describe your study goal…" maxLength={2000}/><button className="primary-button" type="submit" disabled={p.chatBusy || !p.chatInput.trim()}>Send <ArrowRight size={15}/></button></form><div className="privacy-note"><ShieldCheck size={13}/> Don’t share passwords, home addresses, or other sensitive personal information.</div></section><section className="panel prompt-panel"><div className="panel-title">Try asking</div><p className="panel-subtitle">Start with one of these prompts.</p>{['Explain a hard topic in simple steps','Make a 5-day revision plan','Quiz me with 5 questions','Help me understand my mistakes'].map((s,i)=><button key={s} className="suggestion-row" onClick={()=>p.setChatInput(s)}><span>{['01','02','03','04'][i]}</span>{s}<ArrowRight size={14}/></button>)}</section></div>
  if (page === 'Reminders & Timers') return <div className="timer-page-grid"><section className="panel timer-panel"><div className="panel-heading"><div><div className="panel-title"><span className="heading-icon heading-violet"><Timer size={17}/></span>Focus timer</div><p className="panel-subtitle">Give one thing your full attention.</p></div><span className="soft-pill">POMODORO</span></div><div className="timer-tabs"><button className={p.timerMode==='Focus'?'selected':''} onClick={()=>p.setTimer('Focus')}>Focus · 25 min</button><button className={p.timerMode==='Break'?'selected':''} onClick={()=>p.setTimer('Break')}>Break · 5 min</button></div><div className="timer-ring"><div className="timer-ring-inner"><span>{p.timerMode==='Focus'?'TIME TO FOCUS':'TAKE A BREATH'}</span><strong>{p.timeLabel}</strong><small>{p.timerRunning?'Session in progress':'Ready when you are'}</small></div></div><div className="timer-controls"><button className="primary-button" onClick={()=>p.toggleTimer()}>{p.timerRunning?'Pause session':'Start session'} <ArrowRight size={15}/></button><button className="outline-button" onClick={()=>{p.setTimerRunning(false);p.setTimer(p.timerMode)}}>Reset</button></div><p className="timer-hint"><Sparkles size={14}/> Put distractions aside. You only need to begin.</p></section><section className="panel reminders-panel"><div className="panel-title">A gentle routine</div><p className="panel-subtitle">Build breaks into your plan, too.</p>{[{time:'25 min',title:'Focused study',detail:'One topic, one clear goal',color:'violet'},{time:'5 min',title:'Short break',detail:'Stretch, drink water, reset',color:'green'},{time:'25 min',title:'Second focus block',detail:'Return to the next small step',color:'blue'}].map(x=><div className="routine-row" key={x.title}><div className={`routine-icon subject-${x.color}`}><Clock3 size={17}/></div><div><b>{x.title}</b><p>{x.detail}</p></div><span>{x.time}</span></div>)}<form className="modal-form reminder-form" onSubmit={p.saveReminder}><label>Reminder title<input value={p.newReminder} onChange={e=>p.setNewReminder(e.target.value)} placeholder="Review chemistry notes" required maxLength={160}/></label><label>Remind me at<input type="datetime-local" value={p.reminderTime} onChange={e=>p.setReminderTime(e.target.value)} min={new Date().toISOString().slice(0,16)} required/></label><button className="primary-button full-button" type="submit"><Bell size={15}/> Save reminder</button></form><div className="reminder-saved-list"><h3>Saved reminders</h3>{p.reminders.length ? p.reminders.map(r=><button className="suggestion-row" key={r.id} onClick={()=>p.toggleReminder(r)}><span>{r.completed_at?'✓':'○'}</span><span>{r.title}<small>{new Date(r.remind_at).toLocaleString()}</small></span><ArrowRight size={14}/></button>) : <p className="panel-subtitle">No reminders yet.</p>}</div></section></div>
  if (page === 'Syllabus & Datesheet') return <div className="upload-page-grid"><section className="panel upload-panel"><div className="panel-title"><span className="heading-icon heading-blue"><Upload size={17}/></span>Upload your study documents</div><p className="panel-subtitle">Analyse PDFs, images, text files, and CSVs. Review extracted details before saving them to your plan.</p><label className="drop-zone"><input type="file" accept=".pdf,.png,.jpg,.jpeg,.txt,.csv" onChange={e=>p.uploadFile(e.target.files?.[0])}/><span className="drop-icon"><Upload size={22}/></span><b>Choose a file to upload</b><span>PDF, PNG, JPG, TXT or CSV · Maximum 3 MB</span><span className="primary-button">Browse files <ArrowRight size={14}/></span></label><div className="upload-help"><ShieldCheck size={16}/><div><b>Your documents should stay private.</b><p>The original file is processed for extraction and is not retained by this endpoint. Extracted document metadata is saved privately to your account.</p></div></div>{p.documents.length > 0 && <div className="document-review-list"><h3>Documents to review</h3>{p.documents.map(doc=><article className="document-review-card" key={doc.id}><div className="document-review-heading"><FileText size={18}/><div><b>{doc.filename}</b><p>{doc.document_type} · {doc.reviewed ? 'Reviewed' : 'Needs review'}</p></div></div><div className="document-review-summary"><span>{Array.isArray(doc.extracted_data?.subjects)?doc.extracted_data.subjects.length:0} subjects</span><span>{Array.isArray(doc.extracted_data?.chapters)?doc.extracted_data.chapters.length:0} topics</span><span>{Array.isArray(doc.extracted_data?.exams)?doc.extracted_data.exams.length:0} exams</span></div>{Array.isArray(doc.extracted_data?.subjects) && doc.extracted_data.subjects.length > 0 && <div className="extracted-detail-list"><b>Detected subjects</b>{doc.extracted_data.subjects.map((sub:any,i:number)=><div key={`${sub.label||'subject'}-${i}`}><span>{sub.label || 'Unnamed subject'}</span><small>{sub.canonicalName || (sub.slot ? 'Generic slot — confirm subject' : 'Needs confirmation')} · {Math.round((Number(sub.confidence)||0)*100)}% confidence</small>{sub.evidence && <small>Evidence: {String(sub.evidence).slice(0,180)}</small>}</div>)}</div>}{Array.isArray(doc.extracted_data?.chapters) && doc.extracted_data.chapters.length > 0 && <div className="extracted-detail-list"><b>Topics / chapters</b>{doc.extracted_data.chapters.slice(0,30).map((ch:any,i:number)=><div key={`${ch.subject||'topic'}-${i}`}><span>{ch.title || 'Untitled topic'}</span><small>{ch.subject || 'Subject not identified'}</small></div>)}</div>}{Array.isArray(doc.extracted_data?.exams) && doc.extracted_data.exams.length > 0 && <div className="extracted-detail-list"><b>Detected exams</b>{doc.extracted_data.exams.slice(0,20).map((exam:any,i:number)=><div key={`${exam.examName||'exam'}-${i}`}><span>{exam.examName || 'Exam'}</span><small>{exam.subject || 'Subject unclear'} · {exam.examDate || 'Date needs confirmation'}</small>{exam.evidence && <small>Evidence: {String(exam.evidence).slice(0,180)}</small>}</div>)}</div>}{!doc.reviewed && <><p className="review-warning">Check subject names and dates before adding these to your plan. Generic slots such as “Second Language” are not automatically assigned.</p><button className="primary-button" onClick={()=>p.confirmDocument(doc)}>Confirm and add to plan <Check size={15}/></button></>}</article>)}</div>}</section><section className="panel setup-steps"><div className="panel-title">What happens next?</div><p className="panel-subtitle">Turn documents into a plan in three steps.</p>{[{n:'01',title:'Read your syllabus',text:'Identify subjects, chapters, and topics.'},{n:'02',title:'Add exam dates',text:'Map out deadlines and available study days.'},{n:'03',title:'Build your revision plan',text:'Spread topics across manageable sessions.'}].map(s=><div className="setup-step" key={s.n}><span>{s.n}</span><div><b>{s.title}</b><p>{s.text}</p></div></div>)}</section></div>
  if (page === 'My Study Plan') return <div className="single-page-grid"><section className="panel plan-list-panel"><div className="panel-heading"><div><div className="panel-title">Your study sessions</div><p className="panel-subtitle">Check off tasks as you go.</p></div><button className="primary-button" onClick={()=>p.setShowTaskForm(true)}><Plus size={15}/> Add task</button></div>{p.tasks.length ? p.tasks.map(t=><div className="plan-session-row" key={t.id}><span className={`subject-icon subject-${t.color}`}>{t.subject==='Mathematics'?'∑':t.subject==='Physics'?'◈':<BookOpen size={17}/>}</span><div><b>{t.subject}</b><p>{t.detail}</p></div><span className="plan-session-time">{t.time}</span><button className="icon-button small-icon" aria-label={`Delete ${t.detail}`} title="Delete task" onClick={()=>p.deleteTask(t.id)}><X size={15}/></button></div>) : <p className="panel-subtitle">No saved tasks yet. Add your first study task to get started.</p>}</section><section className="panel plan-tip"><div className="heading-icon heading-green"><Sparkles size={17}/></div><h3>Keep your plan realistic</h3><p>Leave a little breathing room between sessions. Short breaks help you return with more attention.</p><button className="text-link" onClick={()=>p.setActive('Reminders & Timers')}>Open focus timer <ArrowRight size={14}/></button></section></div>
  if (page === 'Subjects') { const names = [...new Set([...p.tasks.map(t=>t.subject), ...p.exams.map(e=>e.subject).filter(Boolean), p.secondLanguage, p.sixthSubject].filter((x): x is string => Boolean(x && x.trim())))]; return <div className="subjects-page"><div className="panel subjects-intro"><div><div className="panel-title">Your curriculum subjects</div><p className="panel-subtitle">Subjects are built from your confirmed profile, reviewed documents, exams, and saved tasks. Generic slots are not treated as actual subjects.</p></div><button className="primary-button" onClick={()=>p.setActive('Settings')}>Edit learning profile <ArrowRight size={15}/></button></div><div className="subjects-grid">{names.map((name)=>{const subjectTasks=p.tasks.filter(t=>t.subject===name);const done=subjectTasks.filter(t=>t.done).length;const pct=subjectTasks.length?Math.round(done/subjectTasks.length*100):0;const color=colorForSubject(name);return <article className="panel subject-card" key={name}><span className={`subject-icon subject-${color}`}><BookOpen size={18}/></span><b>{name}</b><span className="subject-topic-count">{subjectTasks.length} saved task{subjectTasks.length===1?'':'s'} · {p.exams.filter(e=>e.subject===name).length} exam{p.exams.filter(e=>e.subject===name).length===1?'':'s'}</span><div className="progress-track"><div className={`progress-fill fill-${color}`} style={{width:`${pct}%`}}/></div><span className="subject-percent">{pct}% task completion</span></article>})}<button className="panel subject-card add-subject-card" onClick={()=>p.setActive('Settings')}><span className="subject-icon subject-teal"><Plus size={18}/></span><b>Add or confirm a subject</b><span className="subject-topic-count">Update your language or elective in your profile.</span></button></div>{!names.length&&<div className="panel empty-plan-panel"><h2>No subjects confirmed yet</h2><p>Update your learning profile or upload a syllabus to discover your subjects.</p><button className="primary-button" onClick={()=>p.setActive('Syllabus & Datesheet')}>Upload a syllabus <Upload size={15}/></button></div>}</div> }
  if (page === 'Exam Plans') return <div className="single-page-grid"><section className="panel plan-list-panel"><div className="panel-heading"><div><div className="panel-title">Your exam dates</div><p className="panel-subtitle">Dates extracted from your documents appear here after review.</p></div><button className="primary-button" onClick={p.generateExamPlan} disabled={p.planBusy}>{p.planBusy?'Building…':'Generate study plan'} <Sparkles size={15}/></button><button className="outline-button" onClick={()=>p.setActive('Syllabus & Datesheet')}><Upload size={15}/> Add datesheet</button></div>{p.exams.length ? [...p.exams].sort((a,b)=>a.exam_date.localeCompare(b.exam_date)).map(e=><div className="plan-session-row" key={e.id}><span className="subject-icon subject-violet"><CalendarDays size={17}/></span><div><b>{e.title}</b><p>{e.subject} {e.notes ? `· ${e.notes}` : ''}</p></div><span className="plan-session-time">{new Date(`${e.exam_date}T12:00:00`).toLocaleDateString()}</span></div>) : <p className="panel-subtitle">No exams saved yet. Upload a datesheet and review the extracted dates first.</p>}<div className="exam-plan-sessions"><h3>Saved revision sessions</h3>{p.tasks.filter(t=>t.notes?.startsWith('AI exam plan') || t.detail.toLowerCase().startsWith('revise:')).sort((a,b)=>(a.scheduled_at||'').localeCompare(b.scheduled_at||'')).map(t=><div className="plan-session-row" key={`plan-${t.id}`}><span className={`subject-icon subject-${t.color}`}><BookOpen size={16}/></span><div><b>{t.subject}</b><p>{t.detail}</p></div><span className="plan-session-time">{t.scheduled_at?new Date(t.scheduled_at).toLocaleString([], {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}):'Unscheduled'}</span></div>)}{!p.tasks.some(t=>t.notes?.startsWith('AI exam plan') || t.detail.toLowerCase().startsWith('revise:'))&&<p className="panel-subtitle">No revision sessions yet. Generate a plan after confirming exams and syllabus topics.</p>}</div></section><section className="panel plan-tip"><div className="heading-icon heading-violet"><BrainCircuit size={17}/></div><h3>Build a revision plan</h3><p>Once the exam dates and syllabus topics are reviewed, StudyPlan can turn topics into manageable study tasks.</p><button className="text-link" onClick={()=>p.setActive('Syllabus & Datesheet')}>Review syllabus <ArrowRight size={14}/></button></section></div>
  if (page === 'Progress') return <div className="progress-page-grid"><section className="panel progress-large"><div className="panel-heading"><div><div className="panel-title">Study time this week</div><p className="panel-subtitle">Time recorded by completed focus timer sessions.</p></div><span className="soft-pill">THIS WEEK</span></div><div className="large-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={p.weeklyProgressData} margin={{top:12,right:12,left:0,bottom:0}}><defs><linearGradient id="largeFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#5c6cf3" stopOpacity={0.24}/><stop offset="100%" stopColor="#5c6cf3" stopOpacity={0.01}/></linearGradient></defs><CartesianGrid stroke="#edf0fa" strokeDasharray="4 5"/><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{fill:'#8b95af',fontSize:12}}/><Tooltip formatter={v=>[`${v} hours`,'Study time']}/><Area type="monotone" dataKey="hours" stroke="#6470f3" strokeWidth={3} fill="url(#largeFill)"/></AreaChart></ResponsiveContainer></div></section><section className="panel report-summary"><div className="panel-title">Your overview</div><div className="report-metric"><span>Tasks completed</span><b>{p.tasks.filter(t=>t.done).length}</b></div><div className="report-metric"><span>Tasks remaining</span><b>{p.tasks.filter(t=>!t.done).length}</b></div><div className="report-metric"><span>Today’s completion</span><b>{Math.round(p.tasks.filter(t=>!t.scheduled_at || localDateKey(new Date(t.scheduled_at))===localDateKey(new Date())).filter(t=>t.done).length/Math.max(p.tasks.filter(t=>!t.scheduled_at || localDateKey(new Date(t.scheduled_at))===localDateKey(new Date())).length,1)*100)}%</b></div><p className="report-note"><Sparkles size={14}/> Study-time reports are based on completed focus timer sessions.</p></section></div>
  return <div className="single-page-grid"><section className="panel settings-panel"><div className="panel-title">Your learning profile</div><p className="panel-subtitle">These details help match aliases and personalise plans.</p><form className="modal-form" onSubmit={p.saveProfile}><label>Grade or year level<select value={p.grade} onChange={e=>p.setGrade(e.target.value)}>{['6','7','8','9','10','11','12','Other'].map(x=><option key={x} value={x}>{x==='Other'?'Other':`Grade ${x}`}</option>)}</select></label><label>Curriculum<select value={p.curriculum} onChange={e=>p.setCurriculum(e.target.value)}>{['CBSE','ICSE','IGCSE','Cambridge International','State Board','Other'].map(x=><option key={x}>{x}</option>)}</select></label><label>Confirmed second language<input value={p.secondLanguage} onChange={e=>p.setSecondLanguage(e.target.value)} placeholder="Hindi, French, Spanish…" maxLength={80}/></label><label>Confirmed sixth / elective subject<input value={p.sixthSubject} onChange={e=>p.setSixthSubject(e.target.value)} placeholder="Artificial Intelligence, Multimedia…" maxLength={100}/></label><label>Daily study goal <b>{p.dailyGoal} minutes</b><input type="range" min="15" max="360" step="15" value={p.dailyGoal} onChange={e=>p.setDailyGoal(Number(e.target.value))}/></label><button className="primary-button" type="submit">Save learning profile <Check size={15}/></button></form></section><section className="panel settings-panel"><div className="panel-title">Account & privacy</div><p className="panel-subtitle">Your records are private to your account through Supabase row-level security.</p><div className="privacy-feature"><ShieldCheck size={18}/><div><b>Private by default</b><p>Documents store extracted text and metadata, not original file bytes. You can delete uploaded document records from your account.</p></div></div><button className="outline-button" onClick={p.deleteDocumentRecords}>Delete my document records</button><button className="outline-button danger-button" onClick={p.deleteAccount}>Delete my account and all data</button></section></div>
}

export default App
