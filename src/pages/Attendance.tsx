import { useState, useEffect } from 'react';
import { UserProfile, AttendanceRecord, Course } from '../types';
import { db } from '../lib/firebase';
import { collection, query, where, onSnapshot, addDoc, serverTimestamp, getDocs, Timestamp } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { CalendarCheck, UserCheck, UserX, Clock, Filter } from 'lucide-react';
import { format } from 'date-fns';
import { handleFirestoreError, OperationType } from '../lib/firebase';

interface AttendanceProps {
  profile: UserProfile | null;
}

export default function Attendance({ profile }: AttendanceProps) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<string>('');
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(false);

  const isTeacher = profile?.role === 'teacher' || profile?.role === 'admin';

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
      const courseList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Course));
      setCourses(courseList);
      if (courseList.length > 0 && !selectedCourse) {
        setSelectedCourse(courseList[0].id);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'courses');
    });

    return () => unsubscribe();
  }, [profile]);

  useEffect(() => {
    if (!selectedCourse) return;

    // Fetch attendance for selected course
    let q;
    if (isTeacher) {
      q = query(collection(db, 'attendance'), where('courseId', '==', selectedCourse));
    } else {
      q = query(collection(db, 'attendance'), where('courseId', '==', selectedCourse), where('studentId', '==', profile?.uid));
    }

    const unsubscribe = onSnapshot(q, (snapshot) => {
      setAttendance(snapshot.docs.map(doc => {
        const data = doc.data();
        return { 
          id: doc.id, 
          ...data,
          date: data.date instanceof Timestamp ? data.date.toDate().toISOString() : data.date
        } as AttendanceRecord;
      }));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'attendance');
    });

    // Fetch students enrolled in the selected course
    const fetchStudents = async () => {
      const q = query(
        collection(db, 'users'), 
        where('role', '==', 'student'),
        where('courses', 'array-contains', selectedCourse)
      );
      const snapshot = await getDocs(q);
      setStudents(snapshot.docs.map(doc => ({ uid: doc.id, ...doc.data() } as UserProfile)));
    };
    fetchStudents();

    return () => unsubscribe();
  }, [selectedCourse]);

  const markAttendance = async (studentId: string, status: 'present' | 'absent' | 'late') => {
    try {
      await addDoc(collection(db, 'attendance'), {
        studentId,
        courseId: selectedCourse,
        status,
        date: new Date().toISOString(),
        markedBy: profile?.uid
      });
    } catch (error) {
      console.error('Error marking attendance:', error);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'present': return <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100 border-none">Present</Badge>;
      case 'absent': return <Badge className="bg-destructive/10 text-destructive hover:bg-destructive/10 border-none">Absent</Badge>;
      case 'late': return <Badge className="bg-orange-100 text-orange-700 hover:bg-orange-100 border-none">Late</Badge>;
      default: return null;
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold text-neutral-900">Attendance Management</h2>
          <p className="text-neutral-500">Track and manage daily attendance records.</p>
        </div>
        <div className="flex items-center gap-3">
          <Select value={selectedCourse} onValueChange={setSelectedCourse}>
            <SelectTrigger className="w-[200px] bg-white border-neutral-200">
              <SelectValue placeholder="Select Course" />
            </SelectTrigger>
            <SelectContent>
              {courses.map(course => (
                <SelectItem key={course.id} value={course.id}>{course.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" size="icon" className="bg-white">
            <Filter className="w-4 h-4" />
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6">
        {isTeacher ? (
          <Card className="border-none shadow-sm">
            <CardHeader>
              <CardTitle className="text-lg font-semibold flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-primary" />
                Mark Attendance for Today ({format(new Date(), 'PP')})
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent border-neutral-100">
                    <TableHead>Student Name</TableHead>
                    <TableHead>ID</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {students.map((student) => {
                    const todayRecord = attendance.find(a => 
                      a.studentId === student.uid && 
                      format(new Date(a.date), 'yyyy-MM-dd') === format(new Date(), 'yyyy-MM-dd')
                    );

                    return (
                      <TableRow key={student.uid} className="border-neutral-50">
                        <TableCell className="font-medium">{student.name}</TableCell>
                        <TableCell className="text-neutral-500">{student.studentId || 'N/A'}</TableCell>
                        <TableCell className="text-right">
                          {todayRecord ? (
                            getStatusBadge(todayRecord.status)
                          ) : (
                            <div className="flex justify-end gap-2">
                              <Button 
                                size="sm" 
                                variant="outline" 
                                className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 border-emerald-100"
                                onClick={() => markAttendance(student.uid, 'present')}
                              >
                                <UserCheck className="w-4 h-4 mr-1" /> Present
                              </Button>
                              <Button 
                                size="sm" 
                                variant="outline" 
                                className="text-destructive hover:text-destructive hover:bg-destructive/5 border-destructive/10"
                                onClick={() => markAttendance(student.uid, 'absent')}
                              >
                                <UserX className="w-4 h-4 mr-1" /> Absent
                              </Button>
                              <Button 
                                size="sm" 
                                variant="outline" 
                                className="text-orange-600 hover:text-orange-700 hover:bg-orange-50 border-orange-100"
                                onClick={() => markAttendance(student.uid, 'late')}
                              >
                                <Clock className="w-4 h-4 mr-1" /> Late
                              </Button>
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-none shadow-sm">
            <CardHeader>
              <CardTitle className="text-lg font-semibold">Your Attendance History</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent border-neutral-100">
                    <TableHead>Date</TableHead>
                    <TableHead>Course</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {attendance
                    .filter(a => a.studentId === profile?.uid)
                    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                    .map((record) => (
                      <TableRow key={record.id} className="border-neutral-50">
                        <TableCell className="font-medium">{format(new Date(record.date), 'PPP')}</TableCell>
                        <TableCell className="text-neutral-500">
                          {courses.find(c => c.id === record.courseId)?.name || 'Unknown Course'}
                        </TableCell>
                        <TableCell>{getStatusBadge(record.status)}</TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
