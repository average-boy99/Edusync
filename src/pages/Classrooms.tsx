import { useState, useEffect, useMemo } from 'react';
import { UserProfile, Course, AttendanceSession, AttendanceRecord, Assignment, Exam, Score, InternalGrade } from '../types';
import { db, handleFirestoreError, OperationType, storage } from '../lib/firebase';
import { collection, query, where, onSnapshot, addDoc, doc, updateDoc, arrayUnion, getDocs, limit, setDoc, Timestamp, orderBy, deleteDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { BookOpen, Plus, Users, GraduationCap, Search, Check, Copy, Link as LinkIcon, LogIn, X, Calendar, FileText, MapPin, Loader2, AlertCircle, Table as TableIcon, ChevronLeft, Edit, LogOut, ChevronRight, CalendarCheck, TrendingUp } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '@/lib/utils';
import * as XLSX from 'xlsx';

// Haversine formula to calculate distance between two points in meters
const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const R = 6371e3; // Earth's radius in meters
  const φ1 = lat1 * Math.PI / 180;
  const φ2 = lat2 * Math.PI / 180;
  const Δφ = (lat2 - lat1) * Math.PI / 180;
  const Δλ = (lon2 - lon1) * Math.PI / 180;

  const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
            Math.cos(φ1) * Math.cos(φ2) *
            Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
};

interface ClassroomsProps {
  profile: UserProfile | null;
}

export default function Classrooms({ profile }: ClassroomsProps) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [allStudents, setAllStudents] = useState<UserProfile[]>([]);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isJoinModalOpen, setIsJoinModalOpen] = useState(false);
  const [isEnrollModalOpen, setIsEnrollModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isStudentListModalOpen, setIsStudentListModalOpen] = useState(false);
  const [isAttendanceModalOpen, setIsAttendanceModalOpen] = useState(false);
  const [isAssignmentModalOpen, setIsAssignmentModalOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [activeSession, setActiveSession] = useState<AttendanceSession | null>(null);
  const [sessionRecords, setSessionRecords] = useState<AttendanceRecord[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [usePin, setUsePin] = useState(false);
  const [sessionPin, setSessionPin] = useState('');
  const [studentPinInput, setStudentPinInput] = useState('');

  const [assignmentForm, setAssignmentForm] = useState({ title: '', description: '', type: 'text' as 'text' | 'pdf' });
  const [assignmentFile, setAssignmentFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [reportData, setReportData] = useState<{
    totalStudents: number;
    avgAttendance: number;
    avgScore: number;
    attendanceByStudent: { name: string; rate: number; studentId: string }[];
    scoreByStudent: { name: string; score: number; studentId: string }[];
    internalGrades: InternalGrade[];
  } | null>(null);
  
  const [newCourse, setNewCourse] = useState({ name: '', code: '', description: '', semester: '1', isSingleUseCode: false });
  const [editCourse, setEditCourse] = useState({ name: '', code: '', description: '', semester: '1' });
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [joinError, setJoinError] = useState('');

  const isTeacher = profile?.role === 'teacher' || profile?.role === 'admin';
  const isStudent = profile?.role === 'student';

  useEffect(() => {
    let q;
    if (profile?.role === 'admin') {
      q = query(collection(db, 'courses'));
    } else if (profile?.role === 'teacher') {
      q = query(collection(db, 'courses'), where('teacherId', '==', profile?.uid));
    } else {
      // For students, only show courses they are enrolled in
      if (profile?.courses && profile.courses.length > 0) {
        q = query(collection(db, 'courses'), where('id', 'in', profile.courses));
      } else {
        setCourses([]);
        return;
      }
    }

    const unsubscribe = onSnapshot(q, (snapshot) => {
      setCourses(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Course)));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'courses');
    });

    const fetchStudents = async () => {
      const sq = query(collection(db, 'users'), where('role', '==', 'student'));
      const snapshot = await getDocs(sq);
      setAllStudents(snapshot.docs.map(doc => ({ uid: doc.id, ...doc.data() } as UserProfile)));
    };
    fetchStudents();

    return () => unsubscribe();
  }, [profile]);

  // Listen for active attendance session when a course is selected
  useEffect(() => {
    if (!selectedCourse) {
      setActiveSession(null);
      return;
    }

    const q = query(
      collection(db, 'attendanceSessions'),
      where('courseId', '==', selectedCourse.id),
      where('isActive', '==', true),
      limit(1)
    );

    const unsubscribeSession = onSnapshot(q, (snapshot) => {
      if (!snapshot.empty) {
        const sessionData = snapshot.docs[0].data();
        const session = { 
          id: snapshot.docs[0].id, 
          ...sessionData,
          startTime: sessionData.startTime instanceof Timestamp ? sessionData.startTime.toDate().toISOString() : sessionData.startTime
        } as AttendanceSession;
        setActiveSession(session);
      } else {
        setActiveSession(null);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'attendanceSessions');
    });

    return () => unsubscribeSession();
  }, [selectedCourse]);

  // Listen for attendance records for the active session
  useEffect(() => {
    if (!selectedCourse || !activeSession || !profile) {
      setSessionRecords([]);
      return;
    }

    // Convert ISO string back to Timestamp for query if needed, 
    // but we can also use the raw data from activeSession if we store it.
    // However, since we listen to activeSession, we can just use its data.
    
    let rq;
    if (isTeacher) {
      // Teachers see all records for this course/session
      rq = query(
        collection(db, 'attendance'),
        where('courseId', '==', selectedCourse.id),
        where('date', '>=', Timestamp.fromDate(new Date(activeSession.startTime)))
      );
    } else {
      // Students only see their own records for this course/session
      rq = query(
        collection(db, 'attendance'),
        where('courseId', '==', selectedCourse.id),
        where('studentId', '==', profile.uid),
        where('date', '>=', Timestamp.fromDate(new Date(activeSession.startTime)))
      );
    }
    
    const unsubscribeRecords = onSnapshot(rq, (rSnap) => {
      setSessionRecords(rSnap.docs.map(d => {
        const data = d.data();
        return { 
          id: d.id, 
          ...data,
          date: data.date instanceof Timestamp ? data.date.toDate().toISOString() : data.date
        } as AttendanceRecord;
      }));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'attendance');
    });

    return () => unsubscribeRecords();
  }, [selectedCourse, activeSession, profile, isTeacher]);

  // Listen for assignments when a course is selected
  useEffect(() => {
    if (!selectedCourse) {
      setAssignments([]);
      return;
    }

    const q = query(
      collection(db, 'assignments'),
      where('courseId', '==', selectedCourse.id),
      orderBy('createdAt', 'desc')
    );

    const unsubscribeAssignments = onSnapshot(q, (snapshot) => {
      setAssignments(snapshot.docs.map(doc => {
        const data = doc.data();
        return { 
          id: doc.id, 
          ...data,
          createdAt: data.createdAt instanceof Timestamp ? data.createdAt.toDate().toISOString() : data.createdAt
        } as Assignment;
      }));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'assignments');
    });

    return () => unsubscribeAssignments();
  }, [selectedCourse]);

  const generateJoinCode = () => {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
  };

  const handleCreateCourse = async () => {
    if (!newCourse.name || !newCourse.code) return;
    try {
      const courseRef = doc(collection(db, 'courses'));
      await setDoc(courseRef, {
        ...newCourse,
        teacherId: profile?.uid,
        id: courseRef.id,
        joinCode: generateJoinCode(),
        isCodeUsed: false,
        createdAt: new Date().toISOString()
      });
      setIsCreateModalOpen(false);
      setNewCourse({ name: '', code: '', description: '', semester: '1', isSingleUseCode: false });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'courses');
    }
  };

  const handleUpdateCourse = async () => {
    if (!selectedCourse || !editCourse.name || !editCourse.code) return;
    try {
      const courseRef = doc(db, 'courses', selectedCourse.id);
      const updateData = {
        name: editCourse.name,
        code: editCourse.code,
        description: editCourse.description,
        semester: editCourse.semester
      };
      
      await updateDoc(courseRef, updateData);
      
      // Update local state for immediate feedback
      setSelectedCourse({
        ...selectedCourse,
        ...updateData
      });
      
      setIsEditModalOpen(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `courses/${selectedCourse.id}`);
    }
  };

  const handleDeleteCourse = async () => {
    if (!selectedCourse) return;
    try {
      await deleteDoc(doc(db, 'courses', selectedCourse.id));
      setIsDeleteModalOpen(false);
      setIsStudentListModalOpen(false);
      setSelectedCourse(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `courses/${selectedCourse.id}`);
    }
  };

  const handleJoinCourse = async () => {
    if (!joinCodeInput || !profile) return;
    setJoinError('');
    try {
      const q = query(collection(db, 'courses'), where('joinCode', '==', joinCodeInput.toUpperCase()), limit(1));
      const snapshot = await getDocs(q);
      
      if (snapshot.empty) {
        setJoinError('Invalid Class Code. Please check and try again.');
        return;
      }

      const courseData = { id: snapshot.docs[0].id, ...snapshot.docs[0].data() } as Course;
      
      if (courseData.isSingleUseCode && courseData.isCodeUsed) {
        setJoinError('This join code has already been used and is no longer valid.');
        return;
      }

      if (profile.courses?.includes(courseData.id)) {
        setJoinError('You are already enrolled in this classroom.');
        return;
      }

      const studentRef = doc(db, 'users', profile.uid);
      
      await updateDoc(studentRef, {
        courses: arrayUnion(courseData.id)
      });

      if (courseData.isSingleUseCode) {
        const courseRef = doc(db, 'courses', courseData.id);
        await updateDoc(courseRef, {
          isCodeUsed: true
        });
      }
      
      setIsJoinModalOpen(false);
      setJoinCodeInput('');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${profile.uid}`);
      setJoinError('An error occurred while joining the class.');
    }
  };

  const enrollStudent = async (studentUid: string) => {
    if (!selectedCourse) return;
    try {
      const studentRef = doc(db, 'users', studentUid);
      await updateDoc(studentRef, {
        courses: arrayUnion(selectedCourse.id)
      });
    } catch (error) {
      console.error('Error enrolling student:', error);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    // You could add a toast here
  };

  const startAttendance = async () => {
    if (!selectedCourse || !profile) return;
    if (usePin && !sessionPin) {
      setLocationError('Please set a 4-digit PIN first.');
      return;
    }
    setIsLocating(true);
    setLocationError('');

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const sessionRef = doc(collection(db, 'attendanceSessions'));
          await setDoc(sessionRef, {
            id: sessionRef.id,
            courseId: selectedCourse.id,
            teacherId: profile.uid,
            startTime: Timestamp.now(),
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            radius: 50, // 50 meters
            isActive: true,
            usePin,
            pin: sessionPin
          });
          setIsLocating(false);
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, 'attendanceSessions');
          setIsLocating(false);
        }
      },
      (error) => {
        setLocationError('Failed to get your location. Please enable GPS.');
        setIsLocating(false);
      },
      { enableHighAccuracy: true }
    );
  };

  const endAttendance = async () => {
    if (!activeSession) return;
    try {
      await updateDoc(doc(db, 'attendanceSessions', activeSession.id), {
        isActive: false,
        endTime: Timestamp.now()
      });
      setIsAttendanceModalOpen(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `attendanceSessions/${activeSession.id}`);
    }
  };

  const markAttendance = async () => {
    if (!activeSession || !profile || !selectedCourse) return;
    
    if (activeSession.usePin && studentPinInput !== activeSession.pin) {
      setLocationError('Incorrect PIN. Please ask your teacher for the code.');
      return;
    }

    setIsLocating(true);
    setLocationError('');

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const distance = calculateDistance(
          position.coords.latitude,
          position.coords.longitude,
          activeSession.latitude,
          activeSession.longitude
        );

        if (distance > activeSession.radius) {
          setLocationError(`You are out of range (${Math.round(distance)}m away). You must be within ${activeSession.radius}m.`);
          setIsLocating(false);
          return;
        }

        try {
          const recordRef = doc(collection(db, 'attendance'));
          await setDoc(recordRef, {
            id: recordRef.id,
            studentId: profile.uid,
            courseId: selectedCourse.id,
            date: Timestamp.now(),
            status: 'present'
          });
          setIsLocating(false);
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, 'attendance');
          setIsLocating(false);
        }
      },
      (error) => {
        setLocationError('Failed to get your location. Please enable GPS.');
        setIsLocating(false);
      },
      { enableHighAccuracy: true }
    );
  };

  const handlePostAssignment = async () => {
    if (!selectedCourse || !profile || !assignmentForm.title) return;
    setIsUploading(true);

    try {
      let fileUrl = '';
      let fileName = '';

      if (assignmentForm.type === 'pdf' && assignmentFile) {
        const fileRef = ref(storage, `assignments/${selectedCourse.id}/${Date.now()}_${assignmentFile.name}`);
        const uploadResult = await uploadBytes(fileRef, assignmentFile);
        fileUrl = await getDownloadURL(uploadResult.ref);
        fileName = assignmentFile.name;
      }

      const assignmentRef = doc(collection(db, 'assignments'));
      await setDoc(assignmentRef, {
        id: assignmentRef.id,
        courseId: selectedCourse.id,
        teacherId: profile.uid,
        title: assignmentForm.title,
        description: assignmentForm.description,
        type: assignmentForm.type,
        fileUrl,
        fileName,
        createdAt: Timestamp.now()
      });

      setIsAssignmentModalOpen(false);
      setAssignmentForm({ title: '', description: '', type: 'text' });
      setAssignmentFile(null);
    } catch (error) {
      console.error('Error posting assignment:', error);
    } finally {
      setIsUploading(false);
    }
  };

  const deleteAssignment = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this assignment?')) return;
    try {
      await deleteDoc(doc(db, 'assignments', id));
    } catch (error) {
      console.error('Error deleting assignment:', error);
    }
  };

  const generateClassReport = async (courseOverride?: Course) => {
    // If courseOverride is an event (from onClick={generateClassReport}), ignore it
    const course = (courseOverride && 'id' in courseOverride) ? courseOverride : selectedCourse;
    if (!course) return;
    
    // Only open the report modal if it's a teacher/admin
    if (isTeacher) {
      setIsReportModalOpen(true);
    }
    
    setReportData(null);

    try {
      const enrolledStudents = allStudents.filter(s => s.courses?.includes(course.id));
      
      // Fetch all attendance for this course
      const attQ = query(collection(db, 'attendance'), where('courseId', '==', course.id));
      const attSnap = await getDocs(attQ);
      const allAtt = attSnap.docs.map(d => d.data() as AttendanceRecord);

      // Fetch all exams for this course to get scores
      const examQ = query(collection(db, 'exams'), where('courseId', '==', course.id));
      const examSnap = await getDocs(examQ);
      const exams = examSnap.docs.map(d => ({ id: d.id, ...d.data() } as Exam));
      const examIds = exams.map(e => e.id);

      let allScores: Score[] = [];
      if (examIds.length > 0) {
        // Firestore 'in' query is limited to 10 elements. Chunk the examIds.
        const chunks = [];
        for (let i = 0; i < examIds.length; i += 10) {
          chunks.push(examIds.slice(i, i + 10));
        }
        
        const scorePromises = chunks.map(chunk => 
          getDocs(query(collection(db, 'scores'), where('examId', 'in', chunk)))
        );
        
        const scoreSnaps = await Promise.all(scorePromises);
        allScores = scoreSnaps.flatMap(snap => snap.docs.map(d => d.data() as Score));
      }

      // Calculate Stats
      const attendanceByStudent = enrolledStudents.map(student => {
        const studentAtt = allAtt.filter(a => a.studentId === student.uid);
        const totalSessions = Array.from(new Set(allAtt.map(a => a.date.split('T')[0]))).length || 1;
        return {
          name: student.name,
          studentId: student.uid,
          rate: Math.round((studentAtt.length / totalSessions) * 100)
        };
      });

      const scoreByStudent = enrolledStudents.map(student => {
        const studentScores = allScores.filter(s => s.studentId === student.uid);
        const avg = studentScores.length > 0 
          ? studentScores.reduce((acc, s) => acc + s.marksObtained, 0) / studentScores.length 
          : 0;
        return {
          name: student.name,
          studentId: student.uid,
          score: Math.round(avg)
        };
      });

      // Fetch internal grades
      const gradeQ = query(collection(db, 'internalGrades'), where('courseId', '==', course.id));
      const gradeSnap = await getDocs(gradeQ);
      const existingGrades = gradeSnap.docs.map(d => d.data() as InternalGrade);

      // Ensure every student has a grade record in the report data
      const internalGrades = enrolledStudents.map(student => {
        const existing = existingGrades.find(g => g.studentId === student.uid);
        const attRate = attendanceByStudent.find(a => a.studentId === student.uid)?.rate || 0;
        // Auto-calculate attendance marks (e.g., 10 marks max)
        const attendanceMarks = Math.round((attRate / 100) * 10);
        
        return existing || {
          id: `temp_${student.uid}`,
          studentId: student.uid,
          courseId: course.id,
          msg1: 0,
          msg2: 0,
          attendanceMarks,
          assignmentMarks: 0,
          otherInternal: 0,
          totalInternal: attendanceMarks,
          updatedAt: new Date().toISOString()
        };
      });

      const avgAttendance = attendanceByStudent.length > 0 
        ? attendanceByStudent.reduce((acc, s) => acc + s.rate, 0) / attendanceByStudent.length 
        : 0;
      
      const avgScore = scoreByStudent.length > 0 
        ? scoreByStudent.reduce((acc, s) => acc + s.score, 0) / scoreByStudent.length 
        : 0;

      setReportData({
        totalStudents: enrolledStudents.length,
        avgAttendance: Math.round(avgAttendance),
        avgScore: Math.round(avgScore),
        attendanceByStudent,
        scoreByStudent,
        internalGrades
      });
    } catch (error) {
      console.error('Error generating report:', error);
    }
  };

  const handleUpdateInternalGrade = async (studentId: string, field: keyof InternalGrade, value: number) => {
    if (!selectedCourse || !reportData) return;

    const currentGrade = reportData.internalGrades.find(g => g.studentId === studentId);
    if (!currentGrade) return;

    const updatedGrade = { ...currentGrade, [field]: value };
    // Recalculate total
    updatedGrade.totalInternal = updatedGrade.msg1 + updatedGrade.msg2 + updatedGrade.attendanceMarks + updatedGrade.assignmentMarks + updatedGrade.otherInternal;
    updatedGrade.updatedAt = new Date().toISOString();

    try {
      const gradeId = updatedGrade.id.startsWith('temp_') ? doc(collection(db, 'internalGrades')).id : updatedGrade.id;
      updatedGrade.id = gradeId;

      await setDoc(doc(db, 'internalGrades', gradeId), updatedGrade);
      
      // Update local state
      setReportData({
        ...reportData,
        internalGrades: reportData.internalGrades.map(g => g.studentId === studentId ? updatedGrade : g)
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `internalGrades/${studentId}`);
    }
  };

  const exportToExcel = () => {
    if (!reportData || !selectedCourse) return;

    const data = reportData.internalGrades.map(grade => {
      const student = allStudents.find(s => s.uid === grade.studentId);
      const att = reportData.attendanceByStudent.find(a => a.studentId === grade.studentId);
      
      return {
        'Roll No': student?.studentId || 'N/A',
        'Student Name': student?.name || 'Unknown',
        'Attendance %': att?.rate || 0,
        'Attendance Marks (10)': grade.attendanceMarks,
        'MSG 1': grade.msg1,
        'MSG 2': grade.msg2,
        'Assignments': grade.assignmentMarks,
        'Other Internal': grade.otherInternal,
        'Total Internal (40)': grade.totalInternal,
      };
    });

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Class Report");
    XLSX.writeFile(wb, `${selectedCourse.name}_Report_${new Date().toLocaleDateString()}.xlsx`);
  };

  const enrolledStudents = selectedCourse ? allStudents.filter(s => s.courses?.includes(selectedCourse.id)) : [];

  return (
    <div className="min-h-screen bg-[#fbfbfb]">
      {selectedCourse && isStudentListModalOpen ? (
        <div className="fixed inset-0 z-50 bg-[#fbfbfb] flex flex-col animate-in fade-in slide-in-from-bottom-4 duration-300">
        {/* Header */}
        <header className="bg-white border-b border-neutral-100 px-8 py-6 flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-6">
            <Button 
              variant="ghost" 
              size="icon" 
              onClick={() => setIsStudentListModalOpen(false)}
              className="rounded-2xl hover:bg-neutral-50"
            >
              <ChevronLeft className="w-6 h-6" />
            </Button>
            <div>
              <h2 className="text-2xl font-bold tracking-tight">{selectedCourse.name}</h2>
              <p className="text-xs font-mono text-neutral-400 uppercase tracking-widest">{selectedCourse.code} • Semester {selectedCourse.semester}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {isTeacher && (
              <>
                <Button 
                  variant="outline" 
                  size="sm" 
                  className="rounded-xl border-neutral-200 font-bold text-[10px] uppercase tracking-widest h-10 px-4"
                  onClick={() => {
                    setEditCourse({
                      name: selectedCourse.name,
                      code: selectedCourse.code,
                      description: selectedCourse.description || '',
                      semester: selectedCourse.semester
                    });
                    setIsEditModalOpen(true);
                  }}
                >
                  <Edit className="w-4 h-4 mr-2" /> Rename
                </Button>
                <Button 
                  variant="outline" 
                  size="sm" 
                  className="rounded-xl border-destructive/20 text-destructive hover:bg-destructive/5 font-bold text-[10px] uppercase tracking-widest h-10 px-4"
                  onClick={() => setIsDeleteModalOpen(true)}
                >
                  <X className="w-4 h-4 mr-2" /> Delete Class
                </Button>
              </>
            )}
            <Button 
              variant="ghost" 
              size="icon" 
              onClick={() => setIsStudentListModalOpen(false)}
              className="rounded-2xl"
            >
              <X className="w-6 h-6" />
            </Button>
          </div>
        </header>

        <div className="flex-1 overflow-hidden flex">
          {/* Main Content Scroll Area */}
          <div className="flex-1 overflow-y-auto p-10">
            <div className="max-w-[1400px] mx-auto space-y-12 pb-32">
              {/* Stats Row */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                <div className="bg-white p-8 rounded-[32px] shadow-sm border border-neutral-50">
                  <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest font-mono mb-2">Enrollment</p>
                  <h3 className="text-4xl font-bold tracking-tighter">{enrolledStudents.length}</h3>
                  <p className="text-xs text-neutral-500 mt-1 font-serif italic">Active students in this classroom</p>
                </div>
                <div className="bg-white p-8 rounded-[32px] shadow-sm border border-neutral-50">
                  <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest font-mono mb-2">Resources</p>
                  <h3 className="text-4xl font-bold tracking-tighter">{assignments.length}</h3>
                  <p className="text-xs text-neutral-500 mt-1 font-serif italic">Total materials posted</p>
                </div>
                <div className="bg-white p-8 rounded-[32px] shadow-sm border border-neutral-50">
                  <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest font-mono mb-2">Attendance</p>
                  <h3 className="text-4xl font-bold tracking-tighter">{reportData?.avgAttendance || 0}%</h3>
                  <p className="text-xs text-neutral-500 mt-1 font-serif italic">Class average engagement</p>
                </div>
              </div>

              {isStudent && (
                <section className="space-y-6">
                  <h3 className="text-xl font-bold tracking-tight">My Performance (Internal Marks)</h3>
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-6">
                    {[
                      { label: 'Attendance', value: reportData?.internalGrades.find(g => g.studentId === profile?.uid)?.attendanceMarks || 0, max: 10 },
                      { label: 'MSG 1', value: reportData?.internalGrades.find(g => g.studentId === profile?.uid)?.msg1 || 0 },
                      { label: 'MSG 2', value: reportData?.internalGrades.find(g => g.studentId === profile?.uid)?.msg2 || 0 },
                      { label: 'Assignments', value: reportData?.internalGrades.find(g => g.studentId === profile?.uid)?.assignmentMarks || 0 },
                      { label: 'Total Internal', value: reportData?.internalGrades.find(g => g.studentId === profile?.uid)?.totalInternal || 0, max: 40, highlight: true },
                    ].map((item, i) => (
                      <div key={i} className={cn(
                        "p-6 rounded-3xl shadow-sm border border-neutral-50 text-center",
                        item.highlight ? "bg-primary text-white" : "bg-white"
                      )}>
                        <p className={cn("text-[10px] uppercase font-bold mb-1 tracking-widest font-mono", item.highlight ? "text-white/60" : "text-neutral-400")}>
                          {item.label}
                        </p>
                        <p className="text-3xl font-bold tracking-tighter">
                          {item.value}{item.max ? <span className={cn("text-xs ml-1 opacity-40")}>/{item.max}</span> : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-12">
                {/* Student List Section */}
                <section className="space-y-6">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xl font-bold tracking-tight">Student Directory</h3>
                    <div className="flex items-center gap-3">
                      <Badge variant="outline" className="rounded-full font-mono text-[10px] uppercase tracking-widest px-3">
                        {enrolledStudents.length} Total
                      </Badge>
                      {isTeacher && (
                        <Button 
                          size="sm" 
                          variant="ghost" 
                          className="text-[10px] font-bold uppercase tracking-widest font-mono"
                          onClick={() => setIsEnrollModalOpen(true)}
                        >
                          <Plus className="w-3 h-3 mr-1" /> Enroll
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className="bg-white rounded-[32px] shadow-sm border border-neutral-50 overflow-hidden">
                    <div className="divide-y divide-neutral-50">
                      {enrolledStudents.map((student) => (
                        <div key={student.uid} className="p-6 flex items-center justify-between hover:bg-neutral-50 transition-colors group">
                          <div className="flex items-center gap-4">
                            <div className="w-12 h-12 rounded-full border-2 border-white shadow-sm overflow-hidden bg-neutral-100 flex items-center justify-center text-neutral-600 font-bold">
                              {student.photoUrl ? (
                                <img src={student.photoUrl} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                              ) : (
                                student.name.charAt(0)
                              )}
                            </div>
                            <div>
                              <p className="font-bold text-neutral-900">{student.name}</p>
                              <p className="text-xs text-neutral-400 font-mono tracking-tighter">{student.studentId || 'NO-ID'} • {student.email}</p>
                            </div>
                          </div>
                          <Button variant="ghost" size="icon" className="opacity-0 group-hover:opacity-100 transition-opacity rounded-xl">
                            <ChevronRight className="w-5 h-5" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>

                {/* Assignments Section */}
                <section className="space-y-6">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xl font-bold tracking-tight">Class Resources</h3>
                    <Button variant="ghost" size="sm" className="text-[10px] font-bold uppercase tracking-widest font-mono">View All</Button>
                  </div>
                  <div className="grid grid-cols-1 gap-4">
                    {assignments.map((assignment) => (
                      <div key={assignment.id} className="bg-white p-6 rounded-3xl shadow-sm border border-neutral-50 flex items-center gap-5 hover:border-primary/20 transition-all group">
                        <div className="w-14 h-14 rounded-2xl bg-neutral-50 flex items-center justify-center text-neutral-400 group-hover:bg-primary/5 group-hover:text-primary transition-all">
                          {assignment.type === 'pdf' ? <FileText className="w-7 h-7" /> : <BookOpen className="w-7 h-7" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-bold text-neutral-900 mb-0.5">{assignment.title}</p>
                          <p className="text-xs text-neutral-500 font-serif italic truncate">{assignment.description}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button 
                            variant="outline" 
                            size="sm" 
                            className="rounded-xl border-neutral-100 hover:bg-neutral-50 font-bold text-[10px] uppercase tracking-widest h-10"
                            onClick={() => window.open(assignment.fileUrl, '_blank')}
                          >
                            Open
                          </Button>
                          {isTeacher && (
                            <Button 
                              variant="ghost" 
                              size="icon" 
                              className="h-10 w-10 text-neutral-400 hover:text-destructive hover:bg-destructive/5 rounded-xl"
                              onClick={() => deleteAssignment(assignment.id)}
                            >
                              <X className="w-4 h-4" />
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                    {assignments.length === 0 && (
                      <div className="py-20 text-center bg-white rounded-[32px] border border-dashed border-neutral-200">
                        <p className="text-neutral-400 font-medium">No resources posted yet</p>
                      </div>
                    )}
                  </div>
                </section>
              </div>
            </div>
          </div>

          {/* Bottom Actions Bar (Floating) */}
          <div className="fixed bottom-10 left-1/2 -translate-x-1/2 bg-neutral-900/90 backdrop-blur-xl p-3 rounded-[32px] shadow-2xl border border-white/10 flex items-center gap-2">
            {isTeacher ? (
              <>
                <Button 
                  className="rounded-2xl h-14 px-8 bg-white text-neutral-900 hover:bg-neutral-100 font-bold text-xs uppercase tracking-widest gap-3"
                  onClick={() => setIsAttendanceModalOpen(true)}
                >
                  <CalendarCheck className="w-5 h-5" />
                  Take Attendance
                </Button>
                <Button 
                  variant="ghost"
                  className="rounded-2xl h-14 px-8 text-white hover:bg-white/10 font-bold text-xs uppercase tracking-widest gap-3"
                  onClick={() => setIsAssignmentModalOpen(true)}
                >
                  <Plus className="w-5 h-5" />
                  Post Resource
                </Button>
                <Button 
                  variant="ghost"
                  className="rounded-2xl h-14 px-8 text-white hover:bg-white/10 font-bold text-xs uppercase tracking-widest gap-3"
                  onClick={() => generateClassReport()}
                >
                  <TrendingUp className="w-5 h-5" />
                  Class Report
                </Button>
              </>
            ) : (
              <Button 
                className="rounded-2xl h-14 px-8 bg-white text-neutral-900 hover:bg-neutral-100 font-bold text-xs uppercase tracking-widest gap-3"
                onClick={() => generateClassReport()}
              >
                <TrendingUp className="w-5 h-5" />
                My Performance
              </Button>
            )}
          </div>
        </div>

        {/* Modals */}

        {/* Assignment Modal */}
        <Dialog open={isAssignmentModalOpen} onOpenChange={setIsAssignmentModalOpen}>
          <DialogContent className="max-w-xl bg-white">
            <DialogHeader>
              <DialogTitle>Post New Assignment</DialogTitle>
              <DialogDescription>
                Create a text-based task or upload a PDF for your students.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-6 py-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Assignment Title</label>
                <Input 
                  placeholder="e.g. Mid-term Research Paper" 
                  value={assignmentForm.title}
                  onChange={(e) => setAssignmentForm({...assignmentForm, title: e.target.value})}
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">Description / Question</label>
                <textarea 
                  className="w-full min-h-[120px] p-3 rounded-xl border border-neutral-200 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none text-sm transition-all"
                  placeholder="Type your assignment details or questions here..."
                  value={assignmentForm.description}
                  onChange={(e) => setAssignmentForm({...assignmentForm, description: e.target.value})}
                />
              </div>

              <div className="space-y-3">
                <label className="text-sm font-medium">Assignment Type</label>
                <div className="grid grid-cols-2 gap-3">
                  <Button 
                    variant={assignmentForm.type === 'text' ? 'default' : 'outline'}
                    className="gap-2 rounded-xl py-6"
                    onClick={() => setAssignmentForm({...assignmentForm, type: 'text'})}
                  >
                    <FileText className="w-4 h-4" /> Text Only
                  </Button>
                  <Button 
                    variant={assignmentForm.type === 'pdf' ? 'default' : 'outline'}
                    className="gap-2 rounded-xl py-6"
                    onClick={() => setAssignmentForm({...assignmentForm, type: 'pdf'})}
                  >
                    <FileText className="w-4 h-4" /> PDF Upload
                  </Button>
                </div>
              </div>

              {assignmentForm.type === 'pdf' && (
                <div className="space-y-2">
                  <label className="text-sm font-medium">Upload PDF File</label>
                  <div className="relative">
                    <Input 
                      type="file" 
                      accept=".pdf"
                      onChange={(e) => setAssignmentFile(e.target.files?.[0] || null)}
                      className="cursor-pointer"
                    />
                    {assignmentFile && (
                      <p className="text-xs text-emerald-600 mt-1 flex items-center gap-1">
                        <Check className="w-3 h-3" /> {assignmentFile.name} selected
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsAssignmentModalOpen(false)}>Cancel</Button>
              <Button 
                onClick={handlePostAssignment} 
                disabled={isUploading || !assignmentForm.title}
                className="gap-2"
              >
                {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                Post Assignment
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

      {/* Class Report Modal */}
      <Dialog open={isReportModalOpen} onOpenChange={setIsReportModalOpen}>
        <DialogContent className="max-w-4xl bg-white max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Class Performance Report</DialogTitle>
            <DialogDescription>
              Detailed analytics for {selectedCourse?.name}
            </DialogDescription>
          </DialogHeader>
          
          {!reportData ? (
            <div className="py-20 flex flex-col items-center justify-center gap-4">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
              <p className="text-sm text-neutral-500 font-medium">Generating detailed report...</p>
            </div>
          ) : (
            <div className="space-y-8 py-4">
              {/* Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card className="bg-blue-50 border-blue-100 shadow-none">
                  <CardContent className="pt-6">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-blue-500/10 rounded-lg">
                        <Users className="w-5 h-5 text-blue-600" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-blue-600/60 uppercase">Total Students</p>
                        <p className="text-2xl font-bold text-blue-900">{reportData.totalStudents}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
                <Card className="bg-emerald-50 border-emerald-100 shadow-none">
                  <CardContent className="pt-6">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-emerald-500/10 rounded-lg">
                        <Calendar className="w-5 h-5 text-emerald-600" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-emerald-600/60 uppercase">Avg Attendance</p>
                        <p className="text-2xl font-bold text-emerald-900">{reportData.avgAttendance}%</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
                <Card className="bg-amber-50 border-amber-100 shadow-none">
                  <CardContent className="pt-6">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-amber-500/10 rounded-lg">
                        <GraduationCap className="w-5 h-5 text-amber-600" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-amber-600/60 uppercase">Avg Score</p>
                        <p className="text-2xl font-bold text-amber-900">{reportData.avgScore}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Detailed Lists */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="space-y-4">
                  <h4 className="font-bold text-neutral-900 flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-primary" />
                    Attendance by Student
                  </h4>
                  <div className="space-y-2 max-h-[300px] overflow-y-auto pr-2 scrollbar-hide">
                    {reportData.attendanceByStudent.map((s, i) => (
                      <div key={i} className="flex items-center justify-between p-3 bg-neutral-50 rounded-xl border border-neutral-100">
                        <span className="text-sm font-medium text-neutral-700">{s.name}</span>
                        <Badge className={cn(
                          "border-none",
                          s.rate >= 75 ? "bg-emerald-500" : s.rate >= 50 ? "bg-amber-500" : "bg-destructive"
                        )}>
                          {s.rate}%
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-4">
                  <h4 className="font-bold text-neutral-900 flex items-center gap-2">
                    <FileText className="w-4 h-4 text-primary" />
                    Average Scores
                  </h4>
                  <div className="space-y-2 max-h-[300px] overflow-y-auto pr-2 scrollbar-hide">
                    {reportData.scoreByStudent.map((s, i) => (
                      <div key={i} className="flex items-center justify-between p-3 bg-neutral-50 rounded-xl border border-neutral-100">
                        <span className="text-sm font-medium text-neutral-700">{s.name}</span>
                        <span className="text-sm font-bold text-neutral-900">{s.score} pts</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Gradebook Section */}
              <div className="space-y-4 pt-8 border-t border-neutral-100">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-neutral-900 flex items-center gap-2">
                    <TableIcon className="w-4 h-4 text-primary" />
                    Internal Marks Gradebook (40 Marks)
                  </h4>
                  <Button variant="outline" size="sm" className="gap-2" onClick={exportToExcel}>
                    <FileText className="w-4 h-4" /> Export to Excel
                  </Button>
                </div>
                
                <div className="overflow-x-auto rounded-xl border border-neutral-200">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-neutral-50 text-neutral-500 uppercase text-[10px] font-bold">
                      <tr>
                        <th className="p-4">Student</th>
                        <th className="p-4 text-center">Att %</th>
                        <th className="p-4 text-center">Att (10)</th>
                        <th className="p-4 text-center">MSG 1</th>
                        <th className="p-4 text-center">MSG 2</th>
                        <th className="p-4 text-center">Asgn</th>
                        <th className="p-4 text-center">Other</th>
                        <th className="p-4 text-center bg-primary/5 text-primary">Total (40)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100">
                      {reportData.internalGrades.map((grade) => {
                        const student = allStudents.find(s => s.uid === grade.studentId);
                        const att = reportData.attendanceByStudent.find(a => a.studentId === grade.studentId);
                        return (
                          <tr key={grade.id} className="hover:bg-neutral-50/50 transition-colors">
                            <td className="p-4">
                              <p className="font-bold text-neutral-900">{student?.name}</p>
                              <p className="text-[10px] text-neutral-400">{student?.studentId || 'No ID'}</p>
                            </td>
                            <td className="p-4 text-center font-mono">{att?.rate}%</td>
                            <td className="p-4 text-center">
                               <Input 
                                 type="number" 
                                 className="w-16 h-8 text-center mx-auto" 
                                 value={grade.attendanceMarks} 
                                 onChange={(e) => handleUpdateInternalGrade(grade.studentId, 'attendanceMarks', parseInt(e.target.value) || 0)}
                               />
                            </td>
                            <td className="p-4 text-center">
                               <Input 
                                 type="number" 
                                 className="w-16 h-8 text-center mx-auto" 
                                 value={grade.msg1} 
                                 onChange={(e) => handleUpdateInternalGrade(grade.studentId, 'msg1', parseInt(e.target.value) || 0)}
                               />
                            </td>
                            <td className="p-4 text-center">
                               <Input 
                                 type="number" 
                                 className="w-16 h-8 text-center mx-auto" 
                                 value={grade.msg2} 
                                 onChange={(e) => handleUpdateInternalGrade(grade.studentId, 'msg2', parseInt(e.target.value) || 0)}
                               />
                            </td>
                            <td className="p-4 text-center">
                               <Input 
                                 type="number" 
                                 className="w-16 h-8 text-center mx-auto" 
                                 value={grade.assignmentMarks} 
                                 onChange={(e) => handleUpdateInternalGrade(grade.studentId, 'assignmentMarks', parseInt(e.target.value) || 0)}
                               />
                            </td>
                            <td className="p-4 text-center">
                               <Input 
                                 type="number" 
                                 className="w-16 h-8 text-center mx-auto" 
                                 value={grade.otherInternal} 
                                 onChange={(e) => handleUpdateInternalGrade(grade.studentId, 'otherInternal', parseInt(e.target.value) || 0)}
                               />
                            </td>
                            <td className="p-4 text-center font-bold text-primary bg-primary/5">
                              {grade.totalInternal}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setIsReportModalOpen(false)}>Close Report</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

        {/* Attendance Modal */}
        <Dialog open={isAttendanceModalOpen} onOpenChange={setIsAttendanceModalOpen}>
          <DialogContent className="max-w-4xl bg-white max-h-[90vh] flex flex-col p-0 overflow-hidden">
            <div className="p-6 border-b border-neutral-100 flex items-center justify-between bg-neutral-50/50">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-primary/10 rounded-lg">
                  <TableIcon className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <DialogTitle className="text-xl font-bold">Attendance Sheet</DialogTitle>
                  <DialogDescription>
                    {selectedCourse.name} • {new Date().toLocaleDateString()}
                  </DialogDescription>
                </div>
              </div>
              {isTeacher && activeSession && (
                <Badge className="bg-emerald-500 animate-pulse">LIVE SESSION ACTIVE</Badge>
              )}
            </div>

            <div className="flex-1 overflow-auto p-6">
              {isTeacher ? (
                <div className="space-y-6">
                  {!activeSession ? (
                    <div className="text-center py-12 bg-neutral-50 rounded-3xl border border-dashed border-neutral-200">
                      <MapPin className="w-12 h-12 text-neutral-300 mx-auto mb-4" />
                      <h3 className="text-lg font-bold text-neutral-900">Start Location-Based Attendance</h3>
                      <p className="text-sm text-neutral-500 mb-6 max-w-xs mx-auto">
                        This will capture your current location. Students must be within 50m of you to mark themselves present.
                      </p>

                      <div className="max-w-xs mx-auto mb-6 p-4 bg-white rounded-2xl border border-neutral-200 space-y-4">
                        <div className="flex items-center justify-between">
                          <label className="text-sm font-medium text-neutral-700">Enable Security PIN</label>
                          <input 
                            type="checkbox" 
                            checked={usePin}
                            onChange={(e) => setUsePin(e.target.checked)}
                            className="w-4 h-4 rounded border-neutral-300 text-primary focus:ring-primary"
                          />
                        </div>
                        {usePin && (
                          <div className="space-y-2">
                            <label className="text-xs text-neutral-400 block text-left">Set 4-Digit PIN</label>
                            <Input 
                              placeholder="e.g. 1234" 
                              maxLength={4}
                              value={sessionPin}
                              onChange={(e) => setSessionPin(e.target.value.replace(/\D/g, ''))}
                              className="text-center font-bold tracking-widest"
                            />
                          </div>
                        )}
                      </div>

                      <Button 
                        onClick={startAttendance} 
                        disabled={isLocating}
                        className="gap-2 px-8 py-6 rounded-xl"
                      >
                        {isLocating ? <Loader2 className="w-5 h-5 animate-spin" /> : <Plus className="w-5 h-5" />}
                        Start Session
                      </Button>
                      {locationError && (
                        <p className="text-xs text-destructive mt-4 flex items-center justify-center gap-1">
                          <AlertCircle className="w-3 h-3" /> {locationError}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between bg-emerald-50 p-4 rounded-2xl border border-emerald-100">
                        <div className="flex items-center gap-3">
                          <div className="w-3 h-3 bg-emerald-500 rounded-full animate-ping" />
                          <p className="text-sm font-bold text-emerald-900">Session in progress...</p>
                        </div>
                        <Button variant="destructive" size="sm" onClick={endAttendance}>End Session</Button>
                      </div>

                      {/* Excel-like Table */}
                      <div className="border border-neutral-200 rounded-2xl overflow-hidden shadow-sm">
                        <table className="w-full text-left border-collapse">
                          <thead className="bg-neutral-50 border-b border-neutral-200">
                            <tr>
                              <th className="p-4 text-xs font-bold text-neutral-500 uppercase tracking-wider">Student Name</th>
                              <th className="p-4 text-xs font-bold text-neutral-500 uppercase tracking-wider">Roll No</th>
                              <th className="p-4 text-xs font-bold text-neutral-500 uppercase tracking-wider">Status</th>
                              <th className="p-4 text-xs font-bold text-neutral-500 uppercase tracking-wider">Time</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-neutral-100">
                            {enrolledStudents.map((student) => {
                              const record = sessionRecords.find(r => r.studentId === student.uid);
                              return (
                                <tr key={student.uid} className="hover:bg-neutral-50/50 transition-colors">
                                  <td className="p-4">
                                    <div className="flex items-center gap-3">
                                      <div className="w-8 h-8 rounded-full overflow-hidden bg-neutral-100">
                                        <img 
                                          src={student.photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${student.uid}`} 
                                          alt="" 
                                          className="w-full h-full object-cover"
                                          referrerPolicy="no-referrer"
                                        />
                                      </div>
                                      <span className="text-sm font-medium text-neutral-900">{student.name}</span>
                                    </div>
                                  </td>
                                  <td className="p-4 text-sm text-neutral-500 font-mono">{student.studentId || 'N/A'}</td>
                                  <td className="p-4">
                                    {record ? (
                                      <Badge className="bg-emerald-500 text-white border-none">Present</Badge>
                                    ) : (
                                      <Badge variant="outline" className="text-neutral-400 border-neutral-200">Pending</Badge>
                                    )}
                                  </td>
                                  <td className="p-4 text-xs text-neutral-400">
                                    {record ? new Date(record.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-'}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-12">
                  {!activeSession ? (
                    <div className="bg-neutral-50 rounded-3xl p-12 border border-dashed border-neutral-200">
                      <Calendar className="w-12 h-12 text-neutral-200 mx-auto mb-4" />
                      <h3 className="text-lg font-bold text-neutral-900">No Active Session</h3>
                      <p className="text-sm text-neutral-500">Wait for your teacher to start the attendance session.</p>
                    </div>
                  ) : (
                    <div className="max-w-md mx-auto space-y-6">
                      <div className="p-8 bg-white rounded-3xl border border-neutral-200 shadow-xl relative overflow-hidden">
                        <div className="absolute top-0 left-0 w-full h-1.5 bg-primary animate-pulse" />
                        <MapPin className="w-12 h-12 text-primary mx-auto mb-4" />
                        <h3 className="text-2xl font-bold text-neutral-900">Verify Presence</h3>
                        <p className="text-sm text-neutral-500 mb-8">
                          You must be within 50 meters of the teacher to mark your attendance.
                        </p>
                        
                        {activeSession.usePin && !sessionRecords.some(r => r.studentId === profile.uid) && (
                          <div className="mb-6 space-y-2 text-left">
                            <label className="text-sm font-medium text-neutral-700">Enter Class PIN</label>
                            <Input 
                              placeholder="4-digit code" 
                              maxLength={4}
                              value={studentPinInput}
                              onChange={(e) => setStudentPinInput(e.target.value.replace(/\D/g, ''))}
                              className="text-center text-xl font-bold tracking-widest py-6"
                            />
                          </div>
                        )}
                        
                        {sessionRecords.some(r => r.studentId === profile.uid) ? (
                          <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-100 flex flex-col items-center gap-2">
                            <Check className="w-8 h-8 text-emerald-500" />
                            <p className="font-bold text-emerald-900">Attendance Marked!</p>
                            <p className="text-xs text-emerald-600">You are successfully checked in.</p>
                          </div>
                        ) : (
                          <Button 
                            onClick={markAttendance} 
                            disabled={isLocating}
                            className="w-full py-8 text-lg rounded-2xl shadow-lg shadow-primary/20"
                          >
                            {isLocating ? <Loader2 className="w-6 h-6 animate-spin mr-2" /> : <MapPin className="w-6 h-6 mr-2" />}
                            Mark Me Present
                          </Button>
                        )}

                        {locationError && (
                          <div className="mt-6 p-4 bg-destructive/5 rounded-xl border border-destructive/10">
                            <p className="text-xs text-destructive font-medium flex items-center gap-2">
                              <AlertCircle className="w-4 h-4" /> {locationError}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>

        {/* Nested Enroll Modal */}
        <Dialog open={isEnrollModalOpen} onOpenChange={setIsEnrollModalOpen}>
          <DialogContent className="max-w-2xl bg-white max-h-[80vh] flex flex-col">
            <DialogHeader>
              <DialogTitle>Enroll Students in {selectedCourse?.name}</DialogTitle>
            </DialogHeader>
            <div className="p-4 space-y-4 flex-1 overflow-hidden flex flex-col">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
                <Input 
                  placeholder="Search students by name or ID..." 
                  className="pl-10"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                />
              </div>
              <div className="flex-1 overflow-y-auto space-y-2 pr-2">
                {allStudents
                  .filter(s => 
                    s.name.toLowerCase().includes(studentSearch.toLowerCase()) || 
                    s.studentId?.includes(studentSearch)
                  )
                  .map((student) => {
                    const isEnrolled = student.courses?.includes(selectedCourse?.id || '');
                    return (
                      <div key={student.uid} className="flex items-center justify-between p-3 rounded-xl border border-neutral-100 hover:bg-neutral-50 transition-colors">
                        <div>
                          <p className="text-sm font-bold text-neutral-900">{student.name}</p>
                          <p className="text-xs text-neutral-500">{student.email} • ID: {student.studentId || 'N/A'}</p>
                        </div>
                        <Button
                          size="sm"
                          variant={isEnrolled ? "ghost" : "outline"}
                          className={cn(isEnrolled ? "text-emerald-600 bg-emerald-50" : "border-neutral-200")}
                          onClick={() => !isEnrolled && enrollStudent(student.uid)}
                          disabled={isEnrolled}
                        >
                          {isEnrolled ? <><Check className="w-4 h-4 mr-1" /> Enrolled</> : "Enroll"}
                        </Button>
                      </div>
                    )
                  })}
              </div>
            </div>
          </DialogContent>
        </Dialog>
        </div>
      ) : (
        <div className="p-8 space-y-8">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
        <div>
          <h2 className="text-4xl font-bold text-neutral-900 tracking-tight">Classrooms</h2>
          <p className="text-neutral-500 mt-1 font-serif italic">
            {isTeacher ? 'Manage your courses and student enrollments.' : 'Access your enrolled classrooms and subjects.'}
          </p>
        </div>
        <div className="flex items-center gap-4">
          {isStudent && (
            <Dialog open={isJoinModalOpen} onOpenChange={setIsJoinModalOpen}>
              <DialogTrigger render={<Button className="gap-2 bg-primary text-white shadow-xl shadow-primary/20 rounded-2xl h-12 px-6 hover:scale-105 transition-transform" />}>
                <LogIn className="w-5 h-5" />
                <span className="font-bold uppercase tracking-widest text-xs">Join with Code</span>
              </DialogTrigger>
              <DialogContent className="bg-white">
                <DialogHeader>
                  <DialogTitle>Join a Classroom</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <p className="text-sm text-neutral-500">Enter the unique 6-digit code shared by your teacher to join their class.</p>
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Class Code</label>
                    <Input 
                      placeholder="e.g. AB12CD" 
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      className="text-center text-2xl font-bold tracking-widest uppercase"
                      maxLength={6}
                    />
                    {joinError && <p className="text-xs text-destructive font-medium">{joinError}</p>}
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setIsJoinModalOpen(false)}>Cancel</Button>
                  <Button onClick={handleJoinCourse} disabled={joinCodeInput.length < 6}>Join Class</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
          {isTeacher && (
            <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
              <DialogTrigger render={<Button className="gap-2 bg-primary text-white shadow-xl shadow-primary/20 rounded-2xl h-12 px-6 hover:scale-105 transition-transform" />}>
                <Plus className="w-5 h-5" />
                <span className="font-bold uppercase tracking-widest text-xs">Create New Class</span>
              </DialogTrigger>
              <DialogContent className="bg-white">
                <DialogHeader>
                  <DialogTitle>Create a New Classroom</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Course Name</label>
                    <Input 
                      placeholder="e.g. Advanced Mathematics" 
                      value={newCourse.name}
                      onChange={(e) => setNewCourse({...newCourse, name: e.target.value})}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Course Code</label>
                    <Input 
                      placeholder="e.g. MATH-301" 
                      value={newCourse.code}
                      onChange={(e) => setNewCourse({...newCourse, code: e.target.value})}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Description</label>
                    <Input 
                      placeholder="e.g. Introduction to Calculus and Linear Algebra" 
                      value={newCourse.description}
                      onChange={(e) => setNewCourse({...newCourse, description: e.target.value})}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Semester</label>
                    <Select 
                      value={newCourse.semester} 
                      onValueChange={(v) => setNewCourse({...newCourse, semester: v})}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select Semester" />
                      </SelectTrigger>
                      <SelectContent>
                        {[1,2,3,4,5,6,7,8].map(s => (
                          <SelectItem key={s} value={s.toString()}>Semester {s}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-center gap-2 pt-2">
                    <input 
                      type="checkbox" 
                      id="singleUse" 
                      checked={newCourse.isSingleUseCode}
                      onChange={(e) => setNewCourse({...newCourse, isSingleUseCode: e.target.checked})}
                      className="w-4 h-4 rounded border-neutral-300 text-primary focus:ring-primary"
                    />
                    <label htmlFor="singleUse" className="text-sm font-medium text-neutral-700">
                      Single-use Join Code (Expires after one student joins)
                    </label>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setIsCreateModalOpen(false)}>Cancel</Button>
                  <Button onClick={handleCreateCourse}>Create Classroom</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-8">
        {courses.map((course) => (
          <Card 
            key={course.id} 
            className={cn(
              "border-none shadow-sm hover:shadow-xl transition-all duration-300 group overflow-hidden cursor-pointer bg-white rounded-[32px] flex flex-col h-full",
            )}
            onClick={() => {
              setSelectedCourse(course);
              setIsStudentListModalOpen(true);
              generateClassReport(course);
            }}
          >
            <div className="h-3 bg-primary/10 group-hover:bg-primary transition-colors duration-500" />
            <CardHeader className="p-8 pb-4">
              <div className="flex justify-between items-start mb-4">
                <Badge className="bg-neutral-100 text-neutral-600 border-none px-3 py-1 rounded-full font-mono text-[10px] uppercase tracking-widest">
                  Semester {course.semester}
                </Badge>
                <div className="w-10 h-10 rounded-2xl bg-neutral-50 flex items-center justify-center text-neutral-300 group-hover:text-primary group-hover:bg-primary/5 transition-all duration-300">
                  <BookOpen className="w-5 h-5" />
                </div>
              </div>
              <CardTitle className="text-2xl font-bold tracking-tight group-hover:text-primary transition-colors">{course.name}</CardTitle>
              <CardDescription className="font-mono text-[10px] uppercase tracking-widest text-neutral-400 mt-1">{course.code}</CardDescription>
              {course.description && (
                <p className="text-sm text-neutral-500 mt-4 line-clamp-2 font-serif italic leading-relaxed">{course.description}</p>
              )}
            </CardHeader>
            <CardContent className="p-8 pt-0 mt-auto space-y-6">
              {isTeacher && (
                <div className="p-5 bg-neutral-50 rounded-3xl border border-neutral-100 group-hover:border-primary/20 transition-colors">
                  <p className="text-[10px] uppercase font-bold text-neutral-400 mb-2 tracking-widest font-mono">Join Code</p>
                  <div className="flex items-center justify-between">
                    <code className={cn(
                      "text-2xl font-bold tracking-[0.2em] font-mono",
                      course.isSingleUseCode && course.isCodeUsed ? "text-neutral-300 line-through" : "text-primary"
                    )}>
                      {course.joinCode}
                    </code>
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      className="h-10 w-10 rounded-xl hover:bg-white hover:shadow-sm" 
                      onClick={(e) => {
                        e.stopPropagation();
                        copyToClipboard(course.joinCode);
                      }}
                      disabled={course.isSingleUseCode && course.isCodeUsed}
                    >
                      <Copy className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between py-2">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center">
                    <Users className="w-4 h-4 text-blue-500" />
                  </div>
                  <span className="text-sm font-medium text-neutral-500">Enrolled Students</span>
                </div>
                <span className="text-lg font-bold text-neutral-900 font-mono">
                  {allStudents.filter(s => s.courses?.includes(course.id)).length}
                </span>
              </div>
              
              {isTeacher && (
                <Button 
                  variant="outline" 
                  className="w-full h-12 rounded-2xl border-neutral-100 hover:bg-neutral-50 hover:border-neutral-200 transition-all font-bold text-xs uppercase tracking-widest"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedCourse(course);
                    setIsEnrollModalOpen(true);
                  }}
                >
                  <Plus className="w-4 h-4 mr-2" /> Add Students
                </Button>
              )}
            </CardContent>
          </Card>
        ))}

        {courses.length === 0 && (
          <div className="col-span-full py-20 text-center bg-white rounded-2xl border border-dashed border-neutral-200">
            <div className="inline-flex p-4 bg-neutral-50 rounded-full mb-4">
              <GraduationCap className="w-8 h-8 text-neutral-300" />
            </div>
            <h3 className="text-lg font-semibold text-neutral-900">No Classrooms Found</h3>
            <p className="text-neutral-500 max-w-xs mx-auto">
              {isTeacher 
                ? "You haven't created any classes yet. Click 'Create New Class' to get started." 
                : "You haven't joined any classes yet. Use a Class Code from your teacher to join."}
            </p>
          </div>
        )}
        </div>
      </div>
    )}

      {/* Enroll Students Modal (Teacher Only) */}
      <Dialog open={isEnrollModalOpen} onOpenChange={setIsEnrollModalOpen}>
        <DialogContent className="max-w-2xl bg-white max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Enroll Students in {selectedCourse?.name}</DialogTitle>
          </DialogHeader>
          
          <div className="p-4 space-y-4 flex-1 overflow-hidden flex flex-col">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
              <Input 
                placeholder="Search students by name or ID..." 
                className="pl-10"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
              />
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-2">
              {allStudents
                .filter(s => 
                  s.name.toLowerCase().includes(studentSearch.toLowerCase()) || 
                  s.studentId?.includes(studentSearch)
                )
                .map((student) => {
                  const isEnrolled = student.courses?.includes(selectedCourse?.id || '');
                  return (
                    <div 
                      key={student.uid} 
                      className="flex items-center justify-between p-3 rounded-xl border border-neutral-100 hover:bg-neutral-50 transition-colors"
                    >
                      <div>
                        <p className="text-sm font-bold text-neutral-900">{student.name}</p>
                        <p className="text-xs text-neutral-500">{student.email} • ID: {student.studentId || 'N/A'}</p>
                      </div>
                      <Button
                        size="sm"
                        variant={isEnrolled ? "ghost" : "outline"}
                        className={cn(
                          isEnrolled ? "text-emerald-600 bg-emerald-50" : "border-neutral-200"
                        )}
                        onClick={() => !isEnrolled && enrollStudent(student.uid)}
                        disabled={isEnrolled}
                      >
                        {isEnrolled ? (
                          <><Check className="w-4 h-4 mr-1" /> Enrolled</>
                        ) : (
                          "Enroll"
                        )}
                      </Button>
                    </div>
                  );
                })}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Classroom Modal */}
      <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
        <DialogContent className="bg-white">
          <DialogHeader>
            <DialogTitle>Rename Classroom</DialogTitle>
            <DialogDescription>Update the details for {selectedCourse?.name}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Course Name</label>
              <Input 
                placeholder="e.g. Advanced Mathematics" 
                value={editCourse.name}
                onChange={(e) => setEditCourse({...editCourse, name: e.target.value})}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Course Code</label>
              <Input 
                placeholder="e.g. MATH-301" 
                value={editCourse.code}
                onChange={(e) => setEditCourse({...editCourse, code: e.target.value})}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Description</label>
              <Input 
                placeholder="e.g. Introduction to Calculus" 
                value={editCourse.description}
                onChange={(e) => setEditCourse({...editCourse, description: e.target.value})}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Semester</label>
              <Select 
                value={editCourse.semester} 
                onValueChange={(v) => setEditCourse({...editCourse, semester: v})}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select Semester" />
                </SelectTrigger>
                <SelectContent>
                  {[1,2,3,4,5,6,7,8].map(s => (
                    <SelectItem key={s} value={s.toString()}>Semester {s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsEditModalOpen(false)}>Cancel</Button>
            <Button onClick={handleUpdateCourse}>Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Classroom Modal */}
      <Dialog open={isDeleteModalOpen} onOpenChange={setIsDeleteModalOpen}>
        <DialogContent className="bg-white">
          <DialogHeader>
            <DialogTitle className="text-destructive">End Classroom?</DialogTitle>
            <DialogDescription>
              This will permanently delete the classroom <strong>{selectedCourse?.name}</strong> and all associated data. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setIsDeleteModalOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDeleteCourse}>End Classroom</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
