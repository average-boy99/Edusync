import { useState, useEffect } from 'react';
import { UserProfile, Feedback as FeedbackType, Course } from '../types';
import { db } from '../lib/firebase';
import { collection, query, where, onSnapshot, addDoc, serverTimestamp } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Star, MessageSquare, Send, User as UserIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

interface FeedbackProps {
  profile: UserProfile | null;
}

export default function Feedback({ profile }: FeedbackProps) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<string>('');
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [feedbacks, setFeedbacks] = useState<FeedbackType[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const isStudent = profile?.role === 'student';
  const isTeacher = profile?.role === 'teacher';
  const isAdmin = profile?.role === 'admin';

  useEffect(() => {
    const qCourses = query(collection(db, 'courses'));
    const unsubCourses = onSnapshot(qCourses, (snapshot) => {
      setCourses(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Course)));
    });

    let qFeedback;
    if (isAdmin) {
      qFeedback = query(collection(db, 'feedback'));
    } else if (isTeacher) {
      qFeedback = query(collection(db, 'feedback'), where('teacherId', '==', profile?.uid));
    } else {
      qFeedback = query(collection(db, 'feedback'), where('studentId', '==', profile?.uid));
    }

    const unsubFeedback = onSnapshot(qFeedback, (snapshot) => {
      setFeedbacks(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as FeedbackType)));
    });

    return () => {
      unsubCourses();
      unsubFeedback();
    };
  }, [profile]);

  const handleSubmit = async () => {
    if (!selectedCourse || rating === 0 || !comment) return;
    
    setSubmitting(true);
    try {
      const course = courses.find(c => c.id === selectedCourse);
      await addDoc(collection(db, 'feedback'), {
        studentId: profile?.uid,
        teacherId: course?.teacherId,
        courseId: selectedCourse,
        rating,
        comment,
        createdAt: new Date().toISOString()
      });
      setRating(0);
      setComment('');
      setSelectedCourse('');
    } catch (error) {
      console.error('Error submitting feedback:', error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-3xl font-bold text-neutral-900">Teacher Feedback</h2>
        <p className="text-neutral-500">Provide constructive feedback to improve the learning experience.</p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Feedback Form (Students Only) */}
        {isStudent && (
          <Card className="lg:col-span-1 border-none shadow-sm h-fit sticky top-8">
            <CardHeader>
              <CardTitle className="text-lg font-semibold">Submit Feedback</CardTitle>
              <CardDescription>Your feedback is anonymous to the teacher.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-600">Select Course</label>
                <Select value={selectedCourse} onValueChange={setSelectedCourse}>
                  <SelectTrigger className="bg-white">
                    <SelectValue placeholder="Choose a course" />
                  </SelectTrigger>
                  <SelectContent>
                    {courses.map(course => (
                      <SelectItem key={course.id} value={course.id}>{course.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-600">Rating</label>
                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      onClick={() => setRating(star)}
                      className="focus:outline-none transition-transform hover:scale-110"
                    >
                      <Star 
                        className={cn(
                          "w-8 h-8",
                          star <= rating ? "fill-yellow-400 text-yellow-400" : "text-neutral-200"
                        )}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-600">Comments</label>
                <Textarea 
                  placeholder="What did you like? What could be improved?" 
                  className="min-h-[120px] bg-white"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                />
              </div>

              <Button 
                className="w-full gap-2" 
                onClick={handleSubmit}
                disabled={submitting || !selectedCourse || rating === 0 || !comment}
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Submitting...' : 'Submit Feedback'}
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Feedback List */}
        <div className={cn("space-y-6", isStudent ? "lg:col-span-2" : "lg:col-span-3")}>
          <h3 className="text-xl font-bold text-neutral-900 flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-primary" />
            {isStudent ? 'Your Previous Feedback' : 'Received Feedback'}
          </h3>
          
          <div className="grid grid-cols-1 gap-4">
            {feedbacks.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).map((item) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
              >
                <Card className="border-none shadow-sm">
                  <CardContent className="p-6">
                    <div className="flex justify-between items-start mb-4">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-primary/5 rounded-lg">
                          <UserIcon className="w-5 h-5 text-primary" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-neutral-900">
                            {courses.find(c => c.id === item.courseId)?.name || 'Course Feedback'}
                          </p>
                          <p className="text-xs text-neutral-400">
                            {format(new Date(item.createdAt), 'PPP')}
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-0.5">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star 
                            key={star}
                            className={cn(
                              "w-4 h-4",
                              star <= item.rating ? "fill-yellow-400 text-yellow-400" : "text-neutral-200"
                            )}
                          />
                        ))}
                      </div>
                    </div>
                    <p className="text-neutral-600 text-sm leading-relaxed italic">
                      "{item.comment}"
                    </p>
                  </CardContent>
                </Card>
              </motion.div>
            ))}

            {feedbacks.length === 0 && (
              <div className="text-center py-12 bg-white rounded-2xl border border-dashed border-neutral-200">
                <p className="text-neutral-400">No feedback records found.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
