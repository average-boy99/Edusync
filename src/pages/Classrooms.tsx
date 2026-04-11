import { useState, useEffect } from 'react';
import { UserProfile, Course } from '../types';
import { db } from '../lib/firebase';
import { collection, query, where, onSnapshot, addDoc, doc, updateDoc, arrayUnion, getDocs, limit } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { BookOpen, Plus, Users, GraduationCap, Search, Check, Copy, Link as LinkIcon, LogIn } from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '@/lib/utils';

interface ClassroomsProps {
  profile: UserProfile | null;
}

export default function Classrooms({ profile }: ClassroomsProps) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [allStudents, setAllStudents] = useState<UserProfile[]>([]);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isJoinModalOpen, setIsJoinModalOpen] = useState(false);
  const [isEnrollModalOpen, setIsEnrollModalOpen] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  
  const [newCourse, setNewCourse] = useState({ name: '', code: '', semester: '1' });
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
    });

    const fetchStudents = async () => {
      const sq = query(collection(db, 'users'), where('role', '==', 'student'));
      const snapshot = await getDocs(sq);
      setAllStudents(snapshot.docs.map(doc => ({ uid: doc.id, ...doc.data() } as UserProfile)));
    };
    fetchStudents();

    return () => unsubscribe();
  }, [profile]);

  const generateJoinCode = () => {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
  };

  const handleCreateCourse = async () => {
    if (!newCourse.name || !newCourse.code) return;
    try {
      const courseId = Math.random().toString(36).substr(2, 9);
      await addDoc(collection(db, 'courses'), {
        ...newCourse,
        teacherId: profile?.uid,
        id: courseId,
        joinCode: generateJoinCode()
      });
      setIsCreateModalOpen(false);
      setNewCourse({ name: '', code: '', semester: '1' });
    } catch (error) {
      console.error('Error creating course:', error);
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

      const courseData = snapshot.docs[0].data() as Course;
      const studentRef = doc(db, 'users', profile.uid);
      
      await updateDoc(studentRef, {
        courses: arrayUnion(courseData.id)
      });
      
      setIsJoinModalOpen(false);
      setJoinCodeInput('');
    } catch (error) {
      console.error('Error joining course:', error);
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

  return (
    <div className="space-y-8">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold text-neutral-900">Classrooms</h2>
          <p className="text-neutral-500">
            {isTeacher ? 'Manage your courses and student enrollments.' : 'Access your enrolled classrooms and subjects.'}
          </p>
        </div>
        <div className="flex gap-2">
          {isStudent && (
            <Dialog open={isJoinModalOpen} onOpenChange={setIsJoinModalOpen}>
              <DialogTrigger render={<Button variant="outline" className="gap-2 border-primary text-primary hover:bg-primary/5" />}>
                <LogIn className="w-4 h-4" /> Join with Code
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
              <DialogTrigger render={<Button className="gap-2" />}>
                <Plus className="w-4 h-4" /> Create New Class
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

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {courses.map((course) => (
          <Card key={course.id} className="border-none shadow-sm hover:shadow-md transition-all group overflow-hidden">
            <div className="h-2 bg-primary" />
            <CardHeader className="pb-3">
              <div className="flex justify-between items-start mb-2">
                <Badge className="bg-primary/10 text-primary border-none">
                  Sem {course.semester}
                </Badge>
                <BookOpen className="w-5 h-5 text-neutral-300 group-hover:text-primary transition-colors" />
              </div>
              <CardTitle className="text-xl font-bold">{course.name}</CardTitle>
              <CardDescription className="font-mono text-xs">{course.code}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {isTeacher && (
                <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-100">
                  <p className="text-[10px] uppercase font-bold text-neutral-400 mb-1">Class Join Code</p>
                  <div className="flex items-center justify-between">
                    <code className="text-lg font-bold text-primary tracking-widest">{course.joinCode}</code>
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      className="h-8 w-8" 
                      onClick={() => copyToClipboard(course.joinCode)}
                    >
                      <Copy className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between text-sm text-neutral-500">
                <span className="flex items-center gap-1">
                  <Users className="w-4 h-4" />
                  Students Enrolled
                </span>
                <span className="font-bold text-neutral-900">
                  {allStudents.filter(s => s.courses?.includes(course.id)).length}
                </span>
              </div>
              
              {isTeacher && (
                <div className="pt-2">
                  <Button 
                    variant="outline" 
                    className="w-full gap-2 border-neutral-200"
                    onClick={() => {
                      setSelectedCourse(course);
                      setIsEnrollModalOpen(true);
                    }}
                  >
                    <Plus className="w-4 h-4" /> Add Students
                  </Button>
                </div>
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
    </div>
  );
}
