export type UserRole = 'student' | 'teacher' | 'admin';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  semester?: string;
  courses?: string[]; // IDs of courses
  studentId?: string;
}

export interface Course {
  id: string;
  name: string;
  code: string;
  teacherId: string;
  semester: string;
  joinCode: string;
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
  courseId: string;
  title: string;
  type: 'MST' | 'Final';
  year: string;
  fileUrl: string;
}

export interface Feedback {
  id: string;
  studentId: string;
  teacherId: string;
  courseId: string;
  rating: number;
  comment: string;
  createdAt: string;
}
