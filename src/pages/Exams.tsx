import { useState, useEffect } from 'react';
import { UserProfile, Exam, Score, Course } from '../types';
import { db } from '../lib/firebase';
import { collection, query, where, onSnapshot, addDoc, getDocs, doc, setDoc, Timestamp } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Calculator, GraduationCap, Plus, Trophy, Target, UserCheck, Save } from 'lucide-react';
import { motion } from 'motion/react';
import { handleFirestoreError, OperationType } from '../lib/firebase';

interface ExamsProps {
  profile: UserProfile | null;
}

export default function Exams({ profile }: ExamsProps) {
  const [exams, setExams] = useState<Exam[]>([]);
  const [scores, setScores] = useState<Score[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<string>('');
  const [selectedExam, setSelectedExam] = useState<string>('');
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [markingData, setMarkingData] = useState<Record<string, string>>({});
  const [isAddExamOpen, setIsAddExamOpen] = useState(false);
  const [newExam, setNewExam] = useState({
    title: '',
    type: 'MST' as Exam['type'],
    maxMarks: '100',
    date: new Date().toISOString().split('T')[0]
  });
  
  // Calculator state
  const [calcMarks, setCalcMarks] = useState({ 
    mst1: '', 
    mst2: '', 
    finalExam: '', 
    assignments: '', 
    attendance: '' 
  });
  const [calcResult, setCalcResult] = useState<{
    total: number;
    mstAvg: number;
    assignAvg: number;
    attendanceMarks: number;
    isEligibleForMst: boolean;
    passedMst: boolean;
  } | null>(null);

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
      if (courseList.length > 0 && !selectedCourse) setSelectedCourse(courseList[0].id);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'courses');
    });
    return () => unsubscribe();
  }, [profile]);

  useEffect(() => {
    if (!selectedCourse) return;

    const qExams = query(collection(db, 'exams'), where('courseId', '==', selectedCourse));
    const unsubExams = onSnapshot(qExams, (snapshot) => {
      const examList = snapshot.docs.map(doc => {
        const data = doc.data();
        return { 
          id: doc.id, 
          ...data,
          date: data.date instanceof Timestamp ? data.date.toDate().toISOString() : data.date
        } as Exam;
      });
      setExams(examList);
      if (examList.length > 0 && !selectedExam) setSelectedExam(examList[0].id);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'exams');
    });

    let qScores;
    if (isTeacher) {
      qScores = query(collection(db, 'scores')); // Teachers see all scores
    } else {
      qScores = query(collection(db, 'scores'), where('studentId', '==', profile?.uid));
    }

    const unsubScores = onSnapshot(qScores, (snapshot) => {
      setScores(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Score)));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'scores');
    });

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

    return () => {
      unsubExams();
      unsubScores();
    };
  }, [selectedCourse]);

  const handleSaveMarks = async (studentId: string) => {
    if (!selectedExam || !markingData[studentId]) return;
    try {
      const scoreId = `${studentId}_${selectedExam}`;
      await setDoc(doc(db, 'scores', scoreId), {
        id: scoreId,
        studentId,
        examId: selectedExam,
        marksObtained: parseFloat(markingData[studentId])
      });
    } catch (error) {
      console.error('Error saving marks:', error);
    }
  };

  const handleAddExam = async () => {
    if (!selectedCourse || !newExam.title) return;
    try {
      const examRef = collection(db, 'exams');
      const docRef = await addDoc(examRef, {
        courseId: selectedCourse,
        title: newExam.title,
        type: newExam.type,
        maxMarks: parseFloat(newExam.maxMarks),
        date: new Date(newExam.date).toISOString()
      });
      // Update the ID field as well
      await setDoc(doc(db, 'exams', docRef.id), { id: docRef.id }, { merge: true });
      setIsAddExamOpen(false);
      setNewExam({ title: '', type: 'MST', maxMarks: '100', date: new Date().toISOString().split('T')[0] });
    } catch (error) {
      console.error('Error adding exam:', error);
    }
  };
  const calculateFinal = () => {
    const m1 = parseFloat(calcMarks.mst1) || 0;
    const m2 = parseFloat(calcMarks.mst2) || 0;
    const final = parseFloat(calcMarks.finalExam) || 0;
    const attPercent = parseFloat(calcMarks.attendance) || 0;
    
    // Parse assignments (comma separated)
    const assignList = calcMarks.assignments.split(',').map(v => parseFloat(v.trim())).filter(v => !isNaN(v));
    const assignAvg = assignList.length > 0 ? assignList.reduce((a, b) => a + b, 0) / assignList.length : 0;
    
    const mstAvg = (m1 + m2) / 2;
    const isEligibleForMst = attPercent > 70;
    const passedMst = mstAvg >= 8;
    
    // Attendance marks (out of 6) - assuming linear scaling for simplicity if not specified
    // or just 6 marks if > 70%? Usually it's a scale. I'll use linear: (att / 100) * 6
    const attendanceMarks = (attPercent / 100) * 6;
    
    const internalTotal = mstAvg + assignAvg + attendanceMarks;
    const total = internalTotal + final;

    setCalcResult({
      total,
      mstAvg,
      assignAvg,
      attendanceMarks,
      isEligibleForMst,
      passedMst
    });
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold text-neutral-900">Exams & Performance</h2>
          <p className="text-neutral-500">Manage scores and calculate final grades.</p>
        </div>
        <Select value={selectedCourse} onValueChange={setSelectedCourse}>
          <SelectTrigger className="w-[200px] bg-white">
            <SelectValue placeholder="Select Classroom" />
          </SelectTrigger>
          <SelectContent>
            {courses.map(course => (
              <SelectItem key={course.id} value={course.id}>{course.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Calculator or Teacher Controls */}
        <div className="lg:col-span-1 space-y-6">
          <Card className="border-none shadow-sm bg-primary/5">
            <CardHeader>
              <CardTitle className="text-lg font-semibold flex items-center gap-2">
                <Calculator className="w-5 h-5 text-primary" />
                Final Grade Calculator
              </CardTitle>
              <CardDescription>Estimate your final score based on weights.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-neutral-600">MST 1 (24)</label>
                  <Input 
                    type="number" 
                    placeholder="0-24" 
                    value={calcMarks.mst1}
                    onChange={(e) => setCalcMarks({...calcMarks, mst1: e.target.value})}
                    className="bg-white"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-neutral-600">MST 2 (24)</label>
                  <Input 
                    type="number" 
                    placeholder="0-24" 
                    value={calcMarks.mst2}
                    onChange={(e) => setCalcMarks({...calcMarks, mst2: e.target.value})}
                    className="bg-white"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-600">Assignments (10 each, comma separated)</label>
                <Input 
                  placeholder="e.g. 8, 9, 7" 
                  value={calcMarks.assignments}
                  onChange={(e) => setCalcMarks({...calcMarks, assignments: e.target.value})}
                  className="bg-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-neutral-600">Final Exam (60)</label>
                  <Input 
                    type="number" 
                    placeholder="0-60" 
                    value={calcMarks.finalExam}
                    onChange={(e) => setCalcMarks({...calcMarks, finalExam: e.target.value})}
                    className="bg-white"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-neutral-600">Attendance %</label>
                  <Input 
                    type="number" 
                    placeholder="e.g. 85" 
                    value={calcMarks.attendance}
                    onChange={(e) => setCalcMarks({...calcMarks, attendance: e.target.value})}
                    className="bg-white"
                  />
                </div>
              </div>
              <Button className="w-full mt-4" onClick={calculateFinal}>Calculate Result</Button>
              
              {calcResult && (
                <motion.div 
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="mt-6 p-4 bg-white rounded-xl space-y-3 border border-primary/20"
                >
                  <div className="text-center pb-2 border-b border-neutral-100">
                    <p className="text-sm text-neutral-500 font-medium">Total Score</p>
                    <h4 className="text-4xl font-bold text-primary mt-1">{calcResult.total.toFixed(1)}/100</h4>
                  </div>
                  
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-neutral-500">MST Average:</span>
                      <span className={cn("font-bold", calcResult.passedMst ? "text-emerald-600" : "text-destructive")}>
                        {calcResult.mstAvg.toFixed(1)}/24
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-500">Assignment Avg:</span>
                      <span className="font-bold text-neutral-700">{calcResult.assignAvg.toFixed(1)}/10</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-500">Attendance Marks:</span>
                      <span className="font-bold text-neutral-700">{calcResult.attendanceMarks.toFixed(1)}/6</span>
                    </div>
                  </div>

                  {!calcResult.isEligibleForMst && (
                    <div className="p-2 bg-destructive/10 text-destructive text-[10px] rounded font-bold uppercase text-center">
                      Low Attendance: Ineligible for MST
                    </div>
                  )}
                  {!calcResult.passedMst && (
                    <div className="p-2 bg-destructive/10 text-destructive text-[10px] rounded font-bold uppercase text-center">
                      Failed MST Section (Min 8 req.)
                    </div>
                  )}
                </motion.div>
              )}
            </CardContent>
          </Card>

          {isTeacher && (
            <Card className="border-none shadow-sm">
              <CardHeader>
                <CardTitle className="text-lg font-semibold">Select Exam to Mark</CardTitle>
              </CardHeader>
              <CardContent>
                <Select value={selectedExam} onValueChange={setSelectedExam}>
                  <SelectTrigger className="w-full bg-white">
                    <SelectValue placeholder="Select Exam" />
                  </SelectTrigger>
                  <SelectContent>
                    {exams.map(exam => (
                      <SelectItem key={exam.id} value={exam.id}>{exam.title} ({exam.type})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right Column: Exam List or Student Marking */}
        <div className="lg:col-span-2 space-y-6">
          {isTeacher && selectedExam ? (
            <Card className="border-none shadow-sm">
              <CardHeader>
                <CardTitle className="text-lg font-semibold">Marking Sheet: {exams.find(e => e.id === selectedExam)?.title}</CardTitle>
                <CardDescription>Enter marks for students enrolled in this class.</CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent border-neutral-100">
                      <TableHead>Student Name</TableHead>
                      <TableHead>Current Marks</TableHead>
                      <TableHead className="text-right">New Marks</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {students.map((student) => {
                      const currentScore = scores.find(s => s.examId === selectedExam && s.studentId === student.uid);
                      return (
                        <TableRow key={student.uid} className="border-neutral-50">
                          <TableCell className="font-medium">{student.name}</TableCell>
                          <TableCell className="text-neutral-500">
                            {currentScore ? `${currentScore.marksObtained}` : 'Not marked'}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-2">
                              <Input 
                                type="number" 
                                className="w-20 h-8 text-right" 
                                placeholder="0"
                                value={markingData[student.uid] || ''}
                                onChange={(e) => setMarkingData({...markingData, [student.uid]: e.target.value})}
                              />
                              <Button size="sm" variant="outline" className="h-8" onClick={() => handleSaveMarks(student.uid)}>
                                <Save className="w-4 h-4" />
                              </Button>
                            </div>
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
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-lg font-semibold">Your Exam Scores</CardTitle>
                  <CardDescription>Official marks assigned by teachers.</CardDescription>
                </div>
                {isTeacher && (
                  <Dialog open={isAddExamOpen} onOpenChange={setIsAddExamOpen}>
                    <DialogTrigger render={(props) => (
                      <Button size="sm" className="gap-2" {...props}>
                        <Plus className="w-4 h-4" /> Add Exam
                      </Button>
                    )} />
                    <DialogContent className="bg-white">
                      <DialogHeader>
                        <DialogTitle>Add New Exam</DialogTitle>
                        <DialogDescription>Create a new exam for this classroom.</DialogDescription>
                      </DialogHeader>
                      <div className="space-y-4 py-4">
                        <div className="space-y-2">
                          <label className="text-sm font-medium">Exam Title</label>
                          <Input 
                            placeholder="e.g. Mid Semester Test 1" 
                            value={newExam.title}
                            onChange={(e) => setNewExam({...newExam, title: e.target.value})}
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <label className="text-sm font-medium">Type</label>
                            <Select 
                              value={newExam.type} 
                              onValueChange={(v: any) => setNewExam({...newExam, type: v})}
                            >
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent className="bg-white">
                                <SelectItem value="MST">MST</SelectItem>
                                <SelectItem value="Final">Final</SelectItem>
                                <SelectItem value="Quiz">Quiz</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-2">
                            <label className="text-sm font-medium">Max Marks</label>
                            <Input 
                              type="number" 
                              value={newExam.maxMarks}
                              onChange={(e) => setNewExam({...newExam, maxMarks: e.target.value})}
                            />
                          </div>
                        </div>
                        <div className="space-y-2">
                          <label className="text-sm font-medium">Date</label>
                          <Input 
                            type="date" 
                            value={newExam.date}
                            onChange={(e) => setNewExam({...newExam, date: e.target.value})}
                          />
                        </div>
                      </div>
                      <DialogFooter>
                        <Button variant="ghost" onClick={() => setIsAddExamOpen(false)}>Cancel</Button>
                        <Button onClick={handleAddExam} disabled={!newExam.title}>Create Exam</Button>
                      </DialogFooter>
                    </DialogContent>
                  </Dialog>
                )}
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent border-neutral-100">
                      <TableHead>Exam Title</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Max Marks</TableHead>
                      <TableHead className="text-right">Your Score</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {exams.map((exam) => {
                      const studentScore = scores.find(s => s.examId === exam.id && s.studentId === profile?.uid);
                      return (
                        <TableRow key={exam.id} className="border-neutral-50">
                          <TableCell className="font-medium">{exam.title}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className="font-normal">{exam.type}</Badge>
                          </TableCell>
                          <TableCell className="text-neutral-500">{exam.maxMarks}</TableCell>
                          <TableCell className="text-right font-bold text-primary">
                            {studentScore ? `${studentScore.marksObtained}` : 'N/A'}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {/* Performance Insights */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="border-none shadow-sm bg-emerald-50/50">
              <CardContent className="p-6 flex items-center gap-4">
                <div className="p-3 bg-emerald-100 rounded-xl">
                  <Trophy className="w-6 h-6 text-emerald-600" />
                </div>
                <div>
                  <p className="text-sm font-medium text-emerald-800">Highest Score</p>
                  <h4 className="text-2xl font-bold text-emerald-900">98/100</h4>
                  <p className="text-xs text-emerald-600">Advanced Algorithms</p>
                </div>
              </CardContent>
            </Card>
            <Card className="border-none shadow-sm bg-blue-50/50">
              <CardContent className="p-6 flex items-center gap-4">
                <div className="p-3 bg-blue-100 rounded-xl">
                  <Target className="w-6 h-6 text-blue-600" />
                </div>
                <div>
                  <p className="text-sm font-medium text-blue-800">Class Rank</p>
                  <h4 className="text-2xl font-bold text-blue-900">#4 / 60</h4>
                  <p className="text-xs text-blue-600">Top 10% of class</p>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
