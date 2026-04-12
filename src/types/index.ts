export type UserRole = 'student' | 'teacher' | 'admin';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  semester?: string;
  courses?: string[]; // IDs of courses
  studentId?: string; // Used as Roll No
  photoUrl?: string;
  course?: string; // Academic course (e.g., BTech CSE)
  phoneNumber?: string;
  isProfileComplete?: boolean;
}

export interface Course {
  id: string;
  name: string;
  code: string;
  description?: string;
  teacherId: string;
  semester: string;
  joinCode: string;
  isSingleUseCode?: boolean;
  isCodeUsed?: boolean;
}

export interface AttendanceRecord {
  id: string;
  studentId: string;
  courseId: string;
  date: string; // ISO string
  status: 'present' | 'absent' | 'late';
}

export interface Exam {
  id: string;
  courseId: string;
  title: string;
  type: 'MST' | 'Final' | 'Quiz';
  maxMarks: number;
  date: string;
}

export interface Score {
  id: string;
  studentId: string;
  examId: string;
  marksObtained: number;
}

export interface QuestionPaper {
  id: string;
  title: string;
  type: 'MST' | 'Final';
  year: string;
  fileUrl: string;
  semester: string;
  subjectName: string;
  courseName: string;
  uploadedBy: string;
  createdAt: string;
}

export interface AttendanceSession {
  id: string;
  courseId: string;
  teacherId: string;
  startTime: string;
  endTime?: string;
  latitude: number;
  longitude: number;
  radius: number; // in meters
  isActive: boolean;
  usePin?: boolean;
  pin?: string;
}

export interface Assignment {
  id: string;
  courseId: string;
  teacherId: string;
  title: string;
  description?: string;
  fileUrl?: string;
  fileName?: string;
  type: 'text' | 'pdf';
  createdAt: string;
  dueDate?: string;
}

export interface InternalGrade {
  id: string;
  studentId: string;
  courseId: string;
  msg1: number;
  msg2: number;
  attendanceMarks: number;
  assignmentMarks: number;
  otherInternal: number;
  totalInternal: number;
  updatedAt: string;
}
