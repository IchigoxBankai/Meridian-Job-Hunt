import type { TrackingStatus } from './types'

export const EMPLOYMENT_TYPES = [
  { id: 'fulltime', label: 'Full-time' },
  { id: 'parttime', label: 'Part-time' },
  { id: 'internship', label: 'Internship' },
  { id: 'contract', label: 'Contract' },
  { id: 'freelance', label: 'Freelance' },
  { id: 'temporary', label: 'Temporary' },
]

export const WORK_ARRANGEMENTS = [
  { id: 'remote', label: 'Remote', desc: 'Work from anywhere' },
  { id: 'hybrid', label: 'Hybrid', desc: 'Split office & home' },
  { id: 'onsite', label: 'On-site', desc: 'In-office role' },
]

export const EXPERIENCE_LEVELS = [
  { id: 'fresher', label: 'Fresher' },
  { id: 'internship', label: 'Internship seeker' },
  { id: 'lt_1', label: 'Less than 1 year' },
  { id: '1_3', label: '1–3 years' },
  { id: '3_5', label: '3–5 years' },
  { id: '5_plus', label: '5+ years' },
]

export const TRACKING_META: Record<TrackingStatus, { label: string; style: string }> = {
  interested: { label: 'Interested', style: 'bg-slate-100 text-slate-700 border-slate-200' },
  planning: { label: 'Planning to Apply', style: 'bg-amber-50 text-amber-800 border-amber-200' },
  applied: { label: 'Applied', style: 'bg-sky-50 text-sky-800 border-sky-200' },
  interview: { label: 'Interview', style: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  offer: { label: 'Offer', style: 'bg-emerald-100 text-emerald-900 border-emerald-300' },
  rejected: { label: 'Rejected', style: 'bg-rose-50 text-rose-700 border-rose-200' },
  not_interested: { label: 'Not Interested', style: 'bg-stone-100 text-stone-500 border-stone-200' },
}

export const SKILL_SUGGESTIONS = [
  'React.js', 'TypeScript', 'JavaScript', 'HTML5', 'CSS3', 'Tailwind CSS', 'Next.js',
  'Node.js', 'Express.js', 'Python', 'FastAPI', 'Django', 'Java', 'SQL', 'PostgreSQL',
  'MongoDB', 'Firebase', 'REST APIs', 'Git', 'GitHub', 'Docker', 'AWS', 'Redux', 'Vite',
  'Testing Library', 'Figma', 'Postman',
]

export const CITY_SUGGESTIONS = [
  'Mumbai', 'Bengaluru', 'Pune', 'Hyderabad', 'Delhi NCR', 'Chennai', 'Kolkata', 'Noida', 'Gurugram', 'Ahmedabad',
]

export const COUNTRIES = [
  'India', 'United States', 'United Kingdom', 'Canada', 'Germany', 'Singapore', 'Australia', 'United Arab Emirates', 'Netherlands', 'Ireland', 'Other',
]

export const INDIA_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat',
  'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh',
  'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab',
  'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh',
  'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands', 'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir',
  'Ladakh', 'Lakshadweep', 'Puducherry',
]

export const CITIES_BY_STATE: Record<string, string[]> = {
  Maharashtra: ['Mumbai', 'Navi Mumbai', 'Thane', 'Pune', 'Nagpur', 'Nashik', 'Aurangabad', 'Kolhapur', 'Solapur', 'Amravati'],
  Karnataka: ['Bengaluru', 'Mysuru', 'Mangaluru', 'Hubballi-Dharwad', 'Belagavi', 'Manipal', 'Udupi'],
  Delhi: ['New Delhi', 'Delhi', 'Dwarka', 'Rohini', 'Saket'],
  Haryana: ['Gurugram', 'Faridabad', 'Panipat', 'Ambala', 'Karnal'],
  'Uttar Pradesh': ['Noida', 'Greater Noida', 'Ghaziabad', 'Lucknow', 'Kanpur', 'Varanasi', 'Agra', 'Prayagraj'],
  Telangana: ['Hyderabad', 'Secunderabad', 'Warangal', 'Nizamabad'],
  'Tamil Nadu': ['Chennai', 'Coimbatore', 'Madurai', 'Tiruchirappalli', 'Salem', 'Vellore'],
  Gujarat: ['Ahmedabad', 'Surat', 'Vadodara', 'Rajkot', 'Gandhinagar'],
  'West Bengal': ['Kolkata', 'Howrah', 'Siliguri', 'Durgapur', 'Asansol'],
  Rajasthan: ['Jaipur', 'Udaipur', 'Jodhpur', 'Kota', 'Ajmer'],
  Kerala: ['Kochi', 'Thiruvananthapuram', 'Kozhikode', 'Thrissur', 'Kottayam'],
  'Madhya Pradesh': ['Indore', 'Bhopal', 'Jabalpur', 'Gwalior', 'Ujjain'],
  Punjab: ['Chandigarh', 'Ludhiana', 'Amritsar', 'Mohali', 'Jalandhar'],
  Bihar: ['Patna', 'Gaya', 'Bhagalpur', 'Muzaffarpur'],
  Odisha: ['Bhubaneswar', 'Cuttack', 'Rourkela', 'Puri'],
  'Andhra Pradesh': ['Visakhapatnam', 'Vijayawada', 'Guntur', 'Tirupati', 'Nellore'],
  Goa: ['Panaji', 'Margao', 'Vasco da Gama', 'Mapusa'],
  Chandigarh: ['Chandigarh'],
}

export const ALL_INDIA_CITIES = Array.from(
  new Set([
    ...CITY_SUGGESTIONS,
    ...Object.values(CITIES_BY_STATE).flat(),
  ])
).sort()

export const EMPLOYMENT_STATUS_OPTIONS = [
  'Student',
  'Fresher / Actively Looking',
  'Internship Seeker',
  'Employed (Actively Looking)',
  'Employed (Open to Opportunities)',
  'Freelancer / Self-Employed',
  'Career Break',
]

export const QUALIFICATION_OPTIONS = [
  'B.Sc. IT',
  'B.Sc. Computer Science',
  'B.Tech / B.E. (CS / IT)',
  'B.Tech / B.E. (Other)',
  'BCA',
  'M.Sc. IT',
  'M.Sc. Computer Science',
  'MCA',
  'M.Tech / M.E.',
  'MBA / PGDM',
  'B.Com',
  'BBA',
  'B.A.',
  'Diploma in Engineering / IT',
  '12th / HSC',
  '10th / SSC',
  'Ph.D.',
  'Other',
]

export const COLLEGE_OPTIONS = [
  'University of Mumbai',
  'Anna Leela College of Commerce & Economics',
  'Savitribai Phule Pune University (SPPU)',
  'IIT Bombay',
  'IIT Delhi',
  'IIT Madras',
  'IIT Kharagpur',
  'IIT Kanpur',
  'IIT Roorkee',
  'NIT Surathkal',
  'NIT Trichy',
  'NIT Warangal',
  'BITS Pilani',
  'Delhi University (DU)',
  'VJTI Mumbai',
  'SPIT Mumbai',
  'DJ Sanghvi College of Engineering',
  'Thadomal Shahani Engineering College (TSEC)',
  'K. J. Somaiya College of Engineering',
  'NMIMS University',
  'VIT Vellore',
  'SRM Institute of Science and Technology',
  'Manipal Institute of Technology',
  'Christ University Bengaluru',
  'Symbiosis International University',
  'Amity University',
  'LPU (Lovely Professional University)',
  'IIIT Hyderabad',
  'IIIT Bangalore',
  'Other',
]

export const GRADUATION_YEARS = Array.from({ length: 31 }, (_, i) => String(2030 - i))

export const ROLE_SUGGESTIONS = [
  'Frontend Developer', 'React Developer', 'Junior Web Developer', 'UI Developer',
  'Associate Software Developer', 'Full Stack Developer', 'JavaScript Developer',
  'Software Engineer', 'Backend Developer', 'Python Developer', 'Web Development Intern',
]

export function sourceLabel(src: string): string {
  if (src === 'naukri') return 'Naukri'
  if (src === 'linkedin') return 'LinkedIn'
  if (src === 'indeed') return 'Indeed'
  return src.charAt(0).toUpperCase() + src.slice(1)
}
