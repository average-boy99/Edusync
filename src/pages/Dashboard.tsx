import { UserProfile } from '../types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { 
  Users, 
  BookOpen, 
  CheckCircle, 
  AlertCircle,
  TrendingUp,
  Calendar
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

const data = [
  { name: 'Mon', attendance: 95 },
  { name: 'Tue', attendance: 88 },
  { name: 'Wed', attendance: 92 },
  { name: 'Thu', attendance: 85 },
  { name: 'Fri', attendance: 90 },
];

const scoreData = [
  { subject: 'Math', score: 85 },
  { subject: 'Physics', score: 78 },
  { subject: 'Chemistry', score: 92 },
  { subject: 'English', score: 88 },
  { subject: 'CS', score: 95 },
];

export default function Dashboard({ profile }: DashboardProps) {
  const isStudent = profile?.role === 'student';
  const isTeacher = profile?.role === 'teacher';

  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-3xl font-bold text-neutral-900">Welcome back, {profile?.name}</h2>
        <p className="text-neutral-500">Here's what's happening in your {profile?.role} portal today.</p>
      </header>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard 
          title="Overall Attendance" 
          value="92%" 
          icon={CheckCircle} 
          trend="+2.5%" 
          color="text-emerald-600"
          bg="bg-emerald-50"
        />
        <StatCard 
          title="Active Courses" 
          value="6" 
          icon={BookOpen} 
          trend="Current Semester" 
          color="text-blue-600"
          bg="bg-blue-50"
        />
        <StatCard 
          title="Average Score" 
          value="87.5" 
          icon={TrendingUp} 
          trend="+5.2%" 
          color="text-purple-600"
          bg="bg-purple-50"
        />
        <StatCard 
          title="Upcoming Exams" 
          value="2" 
          icon={Calendar} 
          trend="Next 7 days" 
          color="text-orange-600"
          bg="bg-orange-50"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Attendance Chart */}
        <Card className="border-none shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg font-semibold">Weekly Attendance Trend</CardTitle>
          </CardHeader>
          <CardContent className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#888', fontSize: 12}} />
                <YAxis axisLine={false} tickLine={false} tick={{fill: '#888', fontSize: 12}} />
                <Tooltip 
                  contentStyle={{borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)'}}
                />
                <Line 
                  type="monotone" 
                  dataKey="attendance" 
                  stroke="#3b82f6" 
                  strokeWidth={3} 
                  dot={{r: 4, fill: '#3b82f6'}}
                  activeDot={{r: 6}}
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Scores Chart */}
        <Card className="border-none shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg font-semibold">Subject Wise Performance</CardTitle>
          </CardHeader>
          <CardContent className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={scoreData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                <XAxis dataKey="subject" axisLine={false} tickLine={false} tick={{fill: '#888', fontSize: 12}} />
                <YAxis axisLine={false} tickLine={false} tick={{fill: '#888', fontSize: 12}} />
                <Tooltip 
                  cursor={{fill: '#f8fafc'}}
                  contentStyle={{borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)'}}
                />
                <Bar dataKey="score" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Recent Activity */}
      <Card className="border-none shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg font-semibold">Recent Activity</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <ActivityItem 
              icon={CheckCircle} 
              title="Attendance Marked" 
              desc="You were marked Present for Advanced Mathematics" 
              time="2 hours ago"
              color="text-emerald-600"
              bg="bg-emerald-50"
            />
            <ActivityItem 
              icon={TrendingUp} 
              title="New Score Published" 
              desc="MST-1 results for Physics are now available" 
              time="5 hours ago"
              color="text-purple-600"
              bg="bg-purple-50"
            />
            <ActivityItem 
              icon={AlertCircle} 
              title="Exam Reminder" 
              desc="Final Question Paper for CS-201 has been uploaded" 
              time="Yesterday"
              color="text-orange-600"
              bg="bg-orange-50"
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function StatCard({ title, value, icon: Icon, trend, color, bg }: any) {
  return (
    <motion.div whileHover={{ y: -4 }} transition={{ duration: 0.2 }}>
      <Card className="border-none shadow-sm overflow-hidden">
        <CardContent className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-neutral-500">{title}</p>
              <h3 className="text-2xl font-bold text-neutral-900 mt-1">{value}</h3>
              <p className="text-xs font-medium text-neutral-400 mt-1">{trend}</p>
            </div>
            <div className={cn("p-3 rounded-xl", bg)}>
              <Icon className={cn("w-6 h-6", color)} />
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}

function ActivityItem({ icon: Icon, title, desc, time, color, bg }: any) {
  return (
    <div className="flex items-start gap-4 p-3 rounded-lg hover:bg-neutral-50 transition-colors">
      <div className={cn("p-2 rounded-lg shrink-0", bg)}>
        <Icon className={cn("w-5 h-5", color)} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-neutral-900">{title}</p>
        <p className="text-sm text-neutral-500 truncate">{desc}</p>
      </div>
      <span className="text-xs text-neutral-400 whitespace-nowrap">{time}</span>
    </div>
  );
}
