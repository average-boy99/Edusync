import { useState, useEffect } from 'react';
import { UserProfile, Exam, Score, Course } from '../types';
import { db } from '../lib/firebase';
import { collection, query, where, onSnapshot, addDoc, getDocs, doc, setDoc } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Calculator, GraduationCap, Plus, Trophy, Target, UserCheck, Save } from 'lucide-react';
import { motion } from 'motion/react';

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
  
  // Calculator state
  const [calcMarks, setCalcMarks] = useState({ mst: '', final: '', assignments: '' });
  const [finalGrade, setFinalGrade] = useState<number | null>(null);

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
    });
    return () => unsubscribe();
  }, [profile]);

  useEffect(() => {
    if (!selectedCourse) return;

    const qExams = query(collection(db, 'exams'), where('courseId', '==', selectedCourse));
    const unsubExams = onSnapshot(qExams, (snapshot) => {
      const examList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Exam));
      setExams(examList);
      if (examList.length > 0 && !selectedExam) setSelectedExam(examList[0].id);
    });

    const qScores = query(collection(db, 'scores'));
    const unsubScores = onSnapshot(qScores, (snapshot) => {
      setScores(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Score)));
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

  const calculateFinal = () => {
    const mst = parseFloat(calcMarks.mst) || 0;
    const final = parseFloat(calcMarks.final) || 0;
    const assignments = parseFloat(calcMarks.assignments) || 0;
    
    const total = (mst * 0.3) + (final * 0.5) + (assignments * 0.2);
    setFinalGrade(total);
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
            <SelectValue placeholder="Select Course" />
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
              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-600">MST Marks (30%)</label>
                <Input 
                  type="number" 
                  placeholder="e.g. 85" 
                  value={calcMarks.mst}
                  onChange={(e) => setCalcMarks({...calcMarks, mst: e.target.value})}
                  className="bg-white"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-600">Final Exam (50%)</label>
                <Input 
                  type="number" 
                  placeholder="e.g. 90" 
                  value={calcMarks.final}
                  onChange={(e) => setCalcMarks({...calcMarks, final: e.target.value})}
                  className="bg-white"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-600">Assignments (20%)</label>
                <Input 
                  type="number" 
                  placeholder="e.g. 95" 
                  value={calcMarks.assignments}
                  onChange={(e) => setCalcMarks({...calcMarks, assignments: e.target.value})}
                  className="bg-white"
                />
              </div>
              <Button className="w-full mt-4" onClick={calculateFinal}>Calculate</Button>
              
              {finalGrade !== null && (
                <motion.div 
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="mt-6 p-4 bg-white rounded-xl text-center border border-primary/20"
                >
                  <p className="text-sm text-neutral-500 font-medium">Estimated Final Grade</p>
                  <h4 className="text-4xl font-bold text-primary mt-1">{finalGrade.toFixed(1)}%</h4>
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
                  <Button size="sm" className="gap-2">
                    <Plus className="w-4 h-4" /> Add Exam
                  </Button>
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
