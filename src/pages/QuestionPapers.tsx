import { useState, useEffect, FormEvent } from 'react';
import { UserProfile, QuestionPaper } from '../types';
import { db, auth, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, onSnapshot, addDoc, serverTimestamp, orderBy } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { FileText, Download, Search, Filter, BookOpen, Upload, Plus, GraduationCap } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface QuestionPapersProps {
  profile: UserProfile | null;
}

export default function QuestionPapers({ profile }: QuestionPapersProps) {
  const [papers, setPapers] = useState<QuestionPaper[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'All' | 'MST' | 'Final'>('All');
  const [filterSemester, setFilterSemester] = useState<string>('All');
  const [filterCourse, setFilterCourse] = useState<string>('All');
  
  // Upload state
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [newPaper, setNewPaper] = useState({
    title: '',
    type: 'MST' as 'MST' | 'Final',
    year: new Date().getFullYear().toString(),
    semester: profile?.semester || '1',
    courseName: profile?.course || '',
    subjectName: '',
    fileUrl: ''
  });

  // Set presets for students
  useEffect(() => {
    if (profile?.role === 'student') {
      if (profile.semester) setFilterSemester(profile.semester);
      if (profile.course) setFilterCourse(profile.course);
      
      setNewPaper(prev => ({
        ...prev,
        semester: profile.semester || '1',
        courseName: profile.course || ''
      }));
    }
  }, [profile]);

  useEffect(() => {
    const qPapers = query(collection(db, 'questionPapers'), orderBy('createdAt', 'desc'));
    const unsubPapers = onSnapshot(qPapers, (snapshot) => {
      setPapers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as QuestionPaper)));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'questionPapers');
    });

    return () => unsubPapers();
  }, []);

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    
    setUploading(true);
    try {
      await addDoc(collection(db, 'questionPapers'), {
        ...newPaper,
        uploadedBy: profile.uid,
        createdAt: serverTimestamp()
      });
      setIsUploadOpen(false);
      setNewPaper({
        title: '',
        type: 'MST',
        year: new Date().getFullYear().toString(),
        semester: profile.semester || '1',
        courseName: profile.course || '',
        subjectName: '',
        fileUrl: ''
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'questionPapers');
    } finally {
      setUploading(false);
    }
  };

  const filteredPapers = papers.filter(paper => {
    const matchesSearch = 
      paper.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      paper.subjectName.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = filterType === 'All' || paper.type === filterType;
    const matchesSemester = filterSemester === 'All' || paper.semester === filterSemester;
    const matchesCourse = filterCourse === 'All' || paper.courseName.toLowerCase().includes(filterCourse.toLowerCase());
    
    return matchesSearch && matchesType && matchesSemester && matchesCourse;
  });

  const semesters = Array.from({ length: 8 }, (_, i) => (i + 1).toString());

  return (
    <div className="space-y-8">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold text-neutral-900">Question Paper Repository</h2>
          <p className="text-neutral-500">Access and share previous year examination papers.</p>
        </div>
        
        <Dialog open={isUploadOpen} onOpenChange={setIsUploadOpen}>
          <DialogTrigger render={<Button className="gap-2" />}>
            <Upload className="w-4 h-4" />
            Upload Paper
          </DialogTrigger>
          <DialogContent className="sm:max-w-[500px] bg-white">
            <DialogHeader>
              <DialogTitle>Upload Question Paper</DialogTitle>
              <DialogDescription>
                Share a previous year paper with the community.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleUpload} className="space-y-4 py-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Subject Name</label>
                  <Input 
                    placeholder="e.g. Data Structures" 
                    required
                    value={newPaper.subjectName}
                    onChange={e => setNewPaper({...newPaper, subjectName: e.target.value})}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Year</label>
                  <Input 
                    placeholder="e.g. 2023" 
                    required
                    value={newPaper.year}
                    onChange={e => setNewPaper({...newPaper, year: e.target.value})}
                  />
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Course</label>
                  <Input 
                    placeholder="e.g. BTech CSE" 
                    required
                    value={newPaper.courseName}
                    onChange={e => setNewPaper({...newPaper, courseName: e.target.value})}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Semester</label>
                  <Select 
                    value={newPaper.semester} 
                    onValueChange={v => setNewPaper({...newPaper, semester: v})}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select Semester" />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      {semesters.map(s => (
                        <SelectItem key={s} value={s}>Semester {s}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">Paper Type</label>
                <Select 
                  value={newPaper.type} 
                  onValueChange={(v: 'MST' | 'Final') => setNewPaper({...newPaper, type: v})}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select Type" />
                  </SelectTrigger>
                  <SelectContent className="bg-white">
                    <SelectItem value="MST">MST (Mid Semester Test)</SelectItem>
                    <SelectItem value="Final">Final Examination</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">File URL</label>
                <Input 
                  placeholder="Link to PDF (Google Drive, etc.)" 
                  required
                  value={newPaper.fileUrl}
                  onChange={e => setNewPaper({...newPaper, fileUrl: e.target.value})}
                />
                <p className="text-[10px] text-neutral-400 italic">Note: Real file upload can be implemented with Firebase Storage.</p>
              </div>

              <DialogFooter>
                <Button type="submit" disabled={uploading} className="w-full">
                  {uploading ? 'Uploading...' : 'Publish Paper'}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="md:col-span-2 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" />
          <Input 
            placeholder="Search by subject..." 
            className="pl-10 bg-white border-neutral-200"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        
        <Select value={filterSemester} onValueChange={setFilterSemester}>
          <SelectTrigger className="bg-white">
            <SelectValue placeholder="Semester" />
          </SelectTrigger>
          <SelectContent className="bg-white">
            <SelectItem value="All">All Semesters</SelectItem>
            {semesters.map(s => (
              <SelectItem key={s} value={s}>Semester {s}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={filterType} onValueChange={(v: any) => setFilterType(v)}>
          <SelectTrigger className="bg-white">
            <SelectValue placeholder="Paper Type" />
          </SelectTrigger>
          <SelectContent className="bg-white">
            <SelectItem value="All">All Types</SelectItem>
            <SelectItem value="MST">MST</SelectItem>
            <SelectItem value="Final">Final</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {profile?.role === 'student' && (
        <div className="flex items-center gap-2 text-sm text-neutral-500 bg-blue-50 p-3 rounded-lg border border-blue-100">
          <GraduationCap className="w-4 h-4 text-blue-600" />
          <span>Showing papers for <strong>{profile.course}</strong>, <strong>Semester {profile.semester}</strong> by default.</span>
          <Button 
            variant="ghost" 
            size="sm" 
            className="ml-auto h-7 text-xs text-blue-600 hover:text-blue-700 hover:bg-blue-100"
            onClick={() => {
              setFilterSemester('All');
              setFilterCourse('All');
            }}
          >
            Clear Presets
          </Button>
        </div>
      )}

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
                {paper.subjectName}
              </CardTitle>
              <CardDescription className="space-y-1">
                <div className="flex items-center gap-1">
                  <BookOpen className="w-3 h-3" />
                  {paper.courseName}
                </div>
                <div className="flex items-center gap-1">
                  <GraduationCap className="w-3 h-3" />
                  Semester {paper.semester}
                </div>
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button 
                variant="outline" 
                className="w-full gap-2 border-neutral-200 hover:bg-primary hover:text-white hover:border-primary transition-all"
                onClick={() => window.open(paper.fileUrl, '_blank')}
              >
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
