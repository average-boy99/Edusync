import { useState, useEffect } from 'react';
import { UserProfile, Course, AttendanceRecord, Score, Exam } from '../types';
import { db } from '../lib/firebase';
import { collection, query, where, onSnapshot, getDocs, Timestamp } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { auth, handleFirestoreError, OperationType } from '../lib/firebase';
import { 
  Users, 
  BookOpen, 
  CheckCircle, 
  AlertCircle,
  TrendingUp,
  Calendar,
  GraduationCap
} from 'lucide-react';
import { motion } from 'motion/react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  LineChart,
  Line
} from 'recharts';
import { cn } from '@/lib/utils';

interface DashboardProps {
  profile: UserProfile | null;
}

interface Activity {
  id: string;
  type: 'attendance' | 'score' | 'exam';
  title: string;
  desc: string;
  time: string;
  timestamp: any;
  icon: any;
  color: string;
  bg: string;
}


export default function Dashboard({ profile }: DashboardProps) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<string>('all');
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [scores, setScores] = useState<Score[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);

  const isStudent = profile?.role === 'student';
  const isTeacher = profile?.role === 'teacher';

  useEffect(() => {
    if (!profile) return;

    let q;
    if (profile.role === 'admin') {
      q = query(collection(db, 'courses'));
    } else if (profile.role === 'teacher') {
      q = query(collection(db, 'courses'), where('teacherId', '==', profile.uid));
    } else {
      if (profile.courses && profile.courses.length > 0) {
        q = query(collection(db, 'courses'), where('id', 'in', profile.courses));
      } else {
        setCourses([]);
        setLoading(false);
        return;
      }
    }

    const unsubCourses = onSnapshot(q, (snapshot) => {
      const courseList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Course));
      setCourses(courseList);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'courses');
    });

    return () => unsubCourses();
  }, [profile]);

  useEffect(() => {
    if (!profile) return;

    let attQuery;
    let scoreQuery;
    let examQuery;

    if (selectedCourse === 'all') {
      if (isStudent) {
        attQuery = query(collection(db, 'attendance'), where('studentId', '==', profile.uid));
        scoreQuery = query(collection(db, 'scores'), where('studentId', '==', profile.uid));
      } else {
        // Teachers see all attendance for their courses
        const courseIds = courses.map(c => c.id);
        if (courseIds.length > 0) {
          attQuery = query(collection(db, 'attendance'), where('courseId', 'in', courseIds));
          scoreQuery = query(collection(db, 'scores')); // Simplified for now
        } else {
          setLoading(false);
          return;
        }
      }
      examQuery = query(collection(db, 'exams'));
    } else {
      if (isStudent) {
        attQuery = query(collection(db, 'attendance'), where('studentId', '==', profile.uid), where('courseId', '==', selectedCourse));
        scoreQuery = query(collection(db, 'scores'), where('studentId', '==', profile.uid)); 
      } else {
        attQuery = query(collection(db, 'attendance'), where('courseId', '==', selectedCourse));
        scoreQuery = query(collection(db, 'scores'));
      }
      examQuery = query(collection(db, 'exams'), where('courseId', '==', selectedCourse));
    }

    const unsubAtt = onSnapshot(attQuery, (snapshot) => {
      setAttendance(snapshot.docs.map(doc => {
        const data = doc.data();
        return {
          ...data,
          date: data.date instanceof Timestamp ? data.date.toDate().toISOString() : data.date
        } as AttendanceRecord;
      }));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'attendance');
    });

    const unsubScores = onSnapshot(scoreQuery, (snapshot) => {
      setScores(snapshot.docs.map(doc => doc.data() as Score));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'scores');
    });

    const unsubExams = onSnapshot(examQuery, (snapshot) => {
      const examList = snapshot.docs.map(doc => {
        const data = doc.data();
        return { 
          id: doc.id, 
          ...data,
          date: data.date instanceof Timestamp ? data.date.toDate().toISOString() : data.date
        } as Exam;
      });
      setExams(examList);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'exams');
    });

    setLoading(false);
    return () => {
      unsubAtt();
      unsubScores();
      unsubExams();
    };
  }, [profile, selectedCourse]);

  useEffect(() => {
    if (!profile) return;

    const newActivities: Activity[] = [];

    // Add Attendance activities
    attendance.slice(0, 5).forEach((att, idx) => {
      const course = courses.find(c => c.id === att.courseId);
      newActivities.push({
        id: `att-${idx}`,
        type: 'attendance',
        title: 'Attendance Marked',
        desc: `You were marked ${att.status} for ${course?.name || 'Class'}`,
        time: att.date,
        timestamp: new Date(att.date),
        icon: CheckCircle,
        color: 'text-emerald-600',
        bg: 'bg-emerald-50'
      });
    });

    // Add Score activities
    scores.slice(0, 5).forEach((score, idx) => {
      const exam = exams.find(e => e.id === score.examId);
      if (exam) {
        newActivities.push({
          id: `score-${idx}`,
          type: 'score',
          title: 'New Score Published',
          desc: `Your result for ${exam.title} is available: ${score.marksObtained}/${exam.maxMarks}`,
          time: exam.date,
          timestamp: new Date(exam.date),
          icon: TrendingUp,
          color: 'text-purple-600',
          bg: 'bg-purple-50'
        });
      }
    });

    // Add Exam activities
    exams.slice(0, 5).forEach((exam, idx) => {
      newActivities.push({
        id: `exam-${idx}`,
        type: 'exam',
        title: 'New Exam Scheduled',
        desc: `${exam.title} (${exam.type}) scheduled for ${exam.date}`,
        time: exam.date,
        timestamp: new Date(exam.date),
        icon: AlertCircle,
        color: 'text-orange-600',
        bg: 'bg-orange-50'
      });
    });

    // Sort by timestamp descending
    const sorted = newActivities.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime()).slice(0, 6);
    setActivities(sorted);
  }, [attendance, scores, exams, courses]);

  // Calculate stats
  const totalClasses = attendance.length;
  const presentClasses = attendance.filter(a => a.status === 'present').length;
  const attendanceRate = totalClasses > 0 ? Math.round((presentClasses / totalClasses) * 100) : 0;

  // Filter scores for selected classroom's exams
  const classroomExamIds = exams.map(e => e.id);
  const relevantScores = selectedCourse === 'all' ? scores : scores.filter(s => classroomExamIds.includes(s.examId));
  const avgScore = relevantScores.length > 0 
    ? (relevantScores.reduce((acc, s) => acc + s.marksObtained, 0) / relevantScores.length).toFixed(1)
    : '0';

  const upcomingExams = exams.filter(e => new Date(e.date) > new Date()).length;

  // Chart data
  const chartData = [
    { name: 'Mon', attendance: 0 },
    { name: 'Tue', attendance: 0 },
    { name: 'Wed', attendance: 0 },
    { name: 'Thu', attendance: 0 },
    { name: 'Fri', attendance: 0 },
  ].map(day => {
    // This is a simplification, in real app we'd group by day of week
    return { ...day, attendance: attendanceRate };
  });

  const scoreChartData = courses.map(course => {
    const courseExams = exams.filter(e => e.courseId === course.id);
    const courseExamIds = courseExams.map(e => e.id);
    const courseScores = scores.filter(s => courseExamIds.includes(s.examId));
    const avg = courseScores.length > 0 
      ? courseScores.reduce((acc, s) => acc + s.marksObtained, 0) / courseScores.length
      : 0;
    return { subject: course.name, score: Math.round(avg) };
  });

  return (
    <div className="space-y-8">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
        <div>
          <h2 className="text-4xl font-bold text-neutral-900 tracking-tight">Dashboard</h2>
          <p className="text-neutral-500 mt-1">Welcome back, <span className="text-primary font-semibold italic serif">{profile?.name}</span>. Here's your overview.</p>
        </div>
        <div className="flex items-center gap-4 bg-white p-2 rounded-2xl border border-neutral-100 shadow-sm">
          <div className="flex items-center gap-2 px-3 border-r border-neutral-100">
            <BookOpen className="w-4 h-4 text-neutral-400" />
            <span className="text-xs font-bold text-neutral-400 uppercase tracking-widest font-mono">Filter</span>
          </div>
          <Select value={selectedCourse} onValueChange={setSelectedCourse}>
            <SelectTrigger className="w-[240px] border-none focus:ring-0 shadow-none bg-transparent font-medium">
              <SelectValue placeholder="All Classrooms" />
            </SelectTrigger>
            <SelectContent className="bg-white border-neutral-100 rounded-xl shadow-xl">
              <SelectItem value="all">All Classrooms</SelectItem>
              {courses.map(course => (
                <SelectItem key={course.id} value={course.id}>{course.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </header>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard 
          title="Attendance Rate" 
          value={`${attendanceRate}%`} 
          icon={CheckCircle} 
          trend={totalClasses > 0 ? `${totalClasses} sessions recorded` : "No data"} 
          color="text-emerald-600"
          bg="bg-emerald-50"
          accent="border-emerald-100"
        />
        <StatCard 
          title="Active Classes" 
          value={courses.length.toString()} 
          icon={BookOpen} 
          trend="Semester 2024" 
          color="text-blue-600"
          bg="bg-blue-50"
          accent="border-blue-100"
        />
        <StatCard 
          title="GPA Equivalent" 
          value={avgScore} 
          icon={TrendingUp} 
          trend={relevantScores.length > 0 ? `Based on ${relevantScores.length} assessments` : "Pending scores"} 
          color="text-purple-600"
          bg="bg-purple-50"
          accent="border-purple-100"
        />
        <StatCard 
          title="Upcoming" 
          value={upcomingExams.toString()} 
          icon={Calendar} 
          trend="Deadlines next 7 days" 
          color="text-orange-600"
          bg="bg-orange-50"
          accent="border-orange-100"
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
        {/* Main Charts Area */}
        <div className="xl:col-span-2 space-y-8">
          <Card className="border-none shadow-sm rounded-3xl overflow-hidden bg-white">
            <CardHeader className="p-8 pb-0">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-xl font-bold tracking-tight">Performance Analytics</CardTitle>
                  <CardDescription className="font-serif italic">Average scores across your enrolled subjects</CardDescription>
                </div>
                <div className="flex items-center gap-2 px-3 py-1 bg-neutral-50 rounded-full border border-neutral-100">
                  <div className="w-2 h-2 bg-purple-500 rounded-full animate-pulse" />
                  <span className="text-[10px] font-bold text-neutral-500 uppercase font-mono">Live Data</span>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-8 h-[400px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={scoreChartData} margin={{ top: 20, right: 30, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                  <XAxis 
                    dataKey="subject" 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{fill: '#a3a3a3', fontSize: 11, fontWeight: 500}} 
                  />
                  <YAxis 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{fill: '#a3a3a3', fontSize: 11, fontWeight: 500}} 
                    domain={[0, 100]} 
                  />
                  <Tooltip 
                    cursor={{fill: '#f8f8f8'}}
                    contentStyle={{borderRadius: '16px', border: 'none', boxShadow: '0 10px 25px rgba(0,0,0,0.05)', padding: '12px'}}
                  />
                  <Bar dataKey="score" fill="var(--color-primary)" radius={[6, 6, 0, 0]} barSize={40} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card className="border-none shadow-sm rounded-3xl overflow-hidden bg-white">
            <CardHeader className="p-8 pb-0">
              <CardTitle className="text-xl font-bold tracking-tight">Attendance Consistency</CardTitle>
              <CardDescription className="font-serif italic">Weekly engagement trend for the current month</CardDescription>
            </CardHeader>
            <CardContent className="p-8 h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#a3a3a3', fontSize: 11}} />
                  <YAxis axisLine={false} tickLine={false} tick={{fill: '#a3a3a3', fontSize: 11}} domain={[0, 100]} />
                  <Tooltip 
                    contentStyle={{borderRadius: '16px', border: 'none', boxShadow: '0 10px 25px rgba(0,0,0,0.05)'}}
                  />
                  <Line 
                    type="monotone" 
                    dataKey="attendance" 
                    stroke="#3b82f6" 
                    strokeWidth={4} 
                    dot={{r: 6, fill: '#3b82f6', strokeWidth: 3, stroke: '#fff'}}
                    activeDot={{r: 8, strokeWidth: 0}}
                  />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>

        {/* Sidebar Activity Area */}
        <div className="space-y-8">
          <Card className="border-none shadow-sm rounded-3xl bg-white h-full flex flex-col">
            <CardHeader className="p-8">
              <div className="flex items-center justify-between">
                <CardTitle className="text-xl font-bold tracking-tight">Recent Activity</CardTitle>
                <Button variant="ghost" size="sm" className="text-xs font-bold text-primary uppercase font-mono tracking-widest">View All</Button>
              </div>
            </CardHeader>
            <CardContent className="p-8 pt-0 flex-1">
              <div className="space-y-6">
                {activities.length > 0 ? (
                  activities.map((activity) => (
                    <ActivityItem 
                      key={activity.id}
                      icon={activity.icon} 
                      title={activity.title} 
                      desc={activity.desc} 
                      time={activity.time}
                      color={activity.color}
                      bg={activity.bg}
                    />
                  ))
                ) : (
                  <div className="flex flex-col items-center justify-center py-20 text-center">
                    <div className="w-16 h-16 bg-neutral-50 rounded-full flex items-center justify-center mb-4">
                      <AlertCircle className="w-8 h-8 text-neutral-200" />
                    </div>
                    <p className="text-neutral-400 font-medium">No recent activity</p>
                  </div>
                )}
              </div>
            </CardContent>
            <div className="p-8 border-t border-neutral-50 bg-neutral-50/30 rounded-b-3xl">
              <div className="p-4 bg-primary rounded-2xl text-white flex items-center justify-between shadow-xl shadow-primary/20">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest opacity-70 mb-1">Upcoming Exam</p>
                  <p className="text-sm font-bold">Mid-Semester Test</p>
                </div>
                <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
                  <Calendar className="w-5 h-5" />
                </div>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function StatCard({ title, value, icon: Icon, trend, color, bg, accent }: any) {
  return (
    <motion.div whileHover={{ y: -6, scale: 1.02 }} transition={{ duration: 0.2 }}>
      <Card className={cn("border-none shadow-sm overflow-hidden bg-white relative group", accent && `border-b-4 ${accent}`)}>
        <CardContent className="p-8">
          <div className="flex items-start justify-between">
            <div className="space-y-2">
              <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest font-mono">{title}</p>
              <h3 className="text-4xl font-bold text-neutral-900 tracking-tighter">{value}</h3>
              <div className="flex items-center gap-1.5">
                <div className={cn("w-1.5 h-1.5 rounded-full", bg.replace('bg-', 'bg-').replace('-50', '-500'))} />
                <p className="text-xs font-medium text-neutral-500">{trend}</p>
              </div>
            </div>
            <div className={cn("p-4 rounded-2xl transition-all duration-300 group-hover:scale-110", bg)}>
              <Icon className={cn("w-7 h-7", color)} />
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}

function ActivityItem({ icon: Icon, title, desc, time, color, bg }: any) {
  return (
    <div className="group flex items-center gap-5 p-4 rounded-2xl hover:bg-neutral-50 transition-all duration-200 border border-transparent hover:border-neutral-100">
      <div className={cn("p-3 rounded-xl shrink-0 transition-transform group-hover:scale-110", bg)}>
        <Icon className={cn("w-5 h-5", color)} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between mb-0.5">
          <p className="text-sm font-bold text-neutral-900">{title}</p>
          <span className="text-[10px] font-bold text-neutral-400 uppercase font-mono">{time}</span>
        </div>
        <p className="text-sm text-neutral-500 truncate font-serif italic">{desc}</p>
      </div>
    </div>
  );
}
