import { useState, useEffect } from 'react';
import { UserProfile, QuestionPaper, Course } from '../types';
import { db } from '../lib/firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { FileText, Download, Search, Filter, BookOpen } from 'lucide-react';

interface QuestionPapersProps {
  profile: UserProfile | null;
}

export default function QuestionPapers({ profile }: QuestionPapersProps) {
  const [papers, setPapers] = useState<QuestionPaper[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'All' | 'MST' | 'Final'>('All');

  useEffect(() => {
    const qCourses = query(collection(db, 'courses'));
    const unsubCourses = onSnapshot(qCourses, (snapshot) => {
      setCourses(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Course)));
    });

    const qPapers = query(collection(db, 'questionPapers'));
    const unsubPapers = onSnapshot(qPapers, (snapshot) => {
      setPapers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as QuestionPaper)));
    });

    return () => {
      unsubCourses();
      unsubPapers();
    };
  }, []);

  const filteredPapers = papers.filter(paper => {
    const matchesSearch = paper.title.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = filterType === 'All' || paper.type === filterType;
    return matchesSearch && matchesType;
  });

  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-3xl font-bold text-neutral-900">Question Paper Repository</h2>
        <p className="text-neutral-500">Access previous year MST and Final examination papers.</p>
      </header>

      <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="relative w-full md:max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
          <Input 
            placeholder="Search by subject or title..." 
            className="pl-10 bg-white border-neutral-200"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto pb-2 md:pb-0">
          {(['All', 'MST', 'Final'] as const).map((type) => (
            <Button
              key={type}
              variant={filterType === type ? 'default' : 'outline'}
              size="sm"
              onClick={() => setFilterType(type)}
              className="rounded-full px-6"
            >
              {type}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredPapers.map((paper) => (
          <Card key={paper.id} className="border-none shadow-sm hover:shadow-md transition-shadow group">
            <CardHeader className="pb-3">
              <div className="flex justify-between items-start mb-2">
                <Badge className={paper.type === 'Final' ? 'bg-blue-100 text-blue-700 hover:bg-blue-100' : 'bg-orange-100 text-orange-700 hover:bg-orange-100'}>
                  {paper.type}
                </Badge>
                <span className="text-xs font-bold text-neutral-400">{paper.year}</span>
              </div>
              <CardTitle className="text-lg font-bold text-neutral-900 group-hover:text-primary transition-colors">
                {paper.title}
              </CardTitle>
              <CardDescription className="flex items-center gap-1">
                <BookOpen className="w-3 h-3" />
                {courses.find(c => c.id === paper.courseId)?.code || 'GEN-101'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="outline" className="w-full gap-2 border-neutral-200 hover:bg-primary hover:text-white hover:border-primary transition-all">
                <Download className="w-4 h-4" />
                Download PDF
              </Button>
            </CardContent>
          </Card>
        ))}

        {filteredPapers.length === 0 && (
          <div className="col-span-full py-20 text-center">
            <div className="inline-flex p-4 bg-neutral-100 rounded-full mb-4">
              <FileText className="w-8 h-8 text-neutral-400" />
            </div>
            <h3 className="text-lg font-semibold text-neutral-900">No papers found</h3>
            <p className="text-neutral-500">Try adjusting your search or filters.</p>
          </div>
        )}
      </div>
    </div>
  );
}
