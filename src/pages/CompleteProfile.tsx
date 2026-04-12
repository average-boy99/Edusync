import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { doc, updateDoc } from 'firebase/firestore';
import { ref, uploadString, getDownloadURL } from 'firebase/storage';
import { db, storage, handleFirestoreError, OperationType } from '../lib/firebase';
import { UserProfile } from '../types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { User, Phone, BookOpen, Hash, Camera, CheckCircle2, ArrowRight, RefreshCw } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface CompleteProfileProps {
  profile: UserProfile | null;
}

export default function CompleteProfile({ profile }: CompleteProfileProps) {
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(1);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    name: profile?.name || '',
    rollNo: '',
    course: '',
    role: profile?.role || 'student',
    phoneNumber: '',
    photoUrl: profile?.photoUrl || '',
    otp: ''
  });

  const [otpSent, setOtpSent] = useState(false);
  const [isOtpVerified, setIsOtpVerified] = useState(false);
  const [otpError, setOtpError] = useState('');
  const [registrationError, setRegistrationError] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);

  const startCamera = async () => {
    try {
      setIsCameraOpen(true);
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: 'user', width: 400, height: 400 } 
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      console.error("Error accessing camera:", err);
      setRegistrationError("Could not access camera. Please ensure permissions are granted.");
      setIsCameraOpen(false);
    }
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const tracks = (videoRef.current.srcObject as MediaStream).getTracks();
      tracks.forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setIsCameraOpen(false);
  };

  const capturePhoto = () => {
    if (videoRef.current && canvasRef.current) {
      const context = canvasRef.current.getContext('2d');
      if (context) {
        canvasRef.current.width = videoRef.current.videoWidth;
        canvasRef.current.height = videoRef.current.videoHeight;
        context.drawImage(videoRef.current, 0, 0);
        const dataUrl = canvasRef.current.toDataURL('image/jpeg');
        setCapturedImage(dataUrl);
        stopCamera();
      }
    }
  };

  const handleSendOtp = () => {
    if (!formData.phoneNumber) return;
    setOtpSent(true);
    setOtpError('');
    // Simulation: In a real app, this would trigger a Firebase Phone Auth or similar
  };

  const handleVerifyOtp = () => {
    // Simulation: Accept '123456' as the valid OTP
    if (formData.otp === '123456') {
      setIsOtpVerified(true);
      setOtpError('');
    } else {
      setOtpError('Invalid OTP. For demo use 123456');
    }
  };

  const handleComplete = async () => {
    if (!profile || !isOtpVerified || !capturedImage) return;
    setLoading(true);
    setRegistrationError('');
    try {
      let finalPhotoUrl = formData.photoUrl;

      // Upload captured image to Firebase Storage
      if (capturedImage.startsWith('data:image')) {
        const storageRef = ref(storage, `profiles/${profile.uid}/photo.jpg`);
        await uploadString(storageRef, capturedImage, 'data_url');
        finalPhotoUrl = await getDownloadURL(storageRef);
      }

      const userRef = doc(db, 'users', profile.uid);
      await updateDoc(userRef, {
        name: formData.name,
        studentId: formData.rollNo,
        course: formData.course,
        role: formData.role,
        phoneNumber: formData.phoneNumber,
        photoUrl: finalPhotoUrl,
        isProfileComplete: true
      });
      setIsSuccess(true);
    } catch (error: any) {
      console.error('Error updating profile:', error);
      setRegistrationError(error.message || 'Failed to complete registration. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-neutral-50 flex items-center justify-center p-4">
      <canvas ref={canvasRef} className="hidden" />
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-lg"
      >
        <Card className="border-none shadow-2xl bg-white overflow-hidden">
          <div className="h-2 bg-primary w-full" />
          <CardHeader className="text-center pb-2">
            <CardTitle className="text-2xl font-bold">Complete Your Profile</CardTitle>
            <CardDescription>A live photo is mandatory for our attendance system.</CardDescription>
          </CardHeader>
          
          <CardContent className="pt-6">
            <div className="flex flex-col items-center mb-8">
              <div className="relative group">
                <div className="w-32 h-32 rounded-2xl overflow-hidden border-4 border-primary/10 shadow-xl bg-neutral-100 flex items-center justify-center">
                  {isCameraOpen ? (
                    <video 
                      ref={videoRef} 
                      autoPlay 
                      playsInline 
                      className="w-full h-full object-cover scale-x-[-1]"
                    />
                  ) : capturedImage ? (
                    <img 
                      src={capturedImage} 
                      alt="Profile" 
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <User className="w-12 h-12 text-neutral-300" />
                  )}
                </div>
                
                <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 flex gap-2">
                  {!isCameraOpen ? (
                    <Button 
                      size="sm" 
                      onClick={startCamera}
                      className="rounded-full shadow-lg gap-2"
                    >
                      {capturedImage ? <RefreshCw className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
                      {capturedImage ? 'Retake' : 'Open Camera'}
                    </Button>
                  ) : (
                    <Button 
                      size="sm" 
                      onClick={capturePhoto}
                      className="rounded-full shadow-lg gap-2 bg-emerald-600 hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Capture
                    </Button>
                  )}
                </div>
              </div>
              <div className="mt-6 text-center">
                <p className="text-[10px] text-neutral-400 font-bold uppercase tracking-widest">
                  {capturedImage ? 'Photo Captured Successfully' : 'Live Photo Required'}
                </p>
              </div>
            </div>

            <div className="space-y-6">
              {step === 1 ? (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium flex items-center gap-2 text-neutral-700">
                      <User className="w-4 h-4 text-primary" /> Full Name
                    </label>
                    <Input 
                      placeholder="Enter your full name" 
                      value={formData.name}
                      onChange={(e) => setFormData({...formData, name: e.target.value})}
                      className="bg-neutral-50 border-neutral-200 focus:bg-white transition-all"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-sm font-medium flex items-center gap-2 text-neutral-700">
                        <User className="w-4 h-4 text-primary" /> I am a...
                      </label>
                      <Select 
                        value={formData.role} 
                        onValueChange={(v) => setFormData({...formData, role: v as any})}
                      >
                        <SelectTrigger className="bg-neutral-50 border-neutral-200">
                          <SelectValue placeholder="Select Role" />
                        </SelectTrigger>
                        <SelectContent className="bg-white">
                          <SelectItem value="student">Student</SelectItem>
                          <SelectItem value="teacher">Teacher</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium flex items-center gap-2 text-neutral-700">
                        <BookOpen className="w-4 h-4 text-primary" /> Course
                      </label>
                      <Select 
                        value={formData.course} 
                        onValueChange={(v) => setFormData({...formData, course: v})}
                      >
                        <SelectTrigger className="bg-neutral-50 border-neutral-200">
                          <SelectValue placeholder="Select Course" />
                        </SelectTrigger>
                        <SelectContent className="bg-white">
                          <SelectItem value="BTech CSE">BTech CSE</SelectItem>
                          <SelectItem value="BTech ME">BTech ME</SelectItem>
                          <SelectItem value="BBA">BBA</SelectItem>
                          <SelectItem value="BCA">BCA</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-medium flex items-center gap-2 text-neutral-700">
                      <Hash className="w-4 h-4 text-primary" /> {formData.role === 'teacher' ? 'Employee ID' : 'Roll No (Optional)'}
                    </label>
                    <Input 
                      placeholder={formData.role === 'teacher' ? "e.g. EMP123" : "e.g. 21BCS101"}
                      value={formData.rollNo}
                      onChange={(e) => setFormData({...formData, rollNo: e.target.value})}
                      className="bg-neutral-50 border-neutral-200 focus:bg-white transition-all"
                    />
                  </div>

                  <Button 
                    className="w-full gap-2 mt-4 py-6 text-lg" 
                    onClick={() => setStep(2)}
                    disabled={!formData.name || !formData.course || !capturedImage}
                  >
                    Next Step <ArrowRight className="w-4 h-4" />
                  </Button>
                  {!capturedImage && (
                    <p className="text-[10px] text-center text-destructive font-bold uppercase">Please capture a photo to proceed</p>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium flex items-center gap-2 text-neutral-700">
                      <Phone className="w-4 h-4 text-primary" /> Phone Number
                    </label>
                    <div className="flex gap-2">
                      <Input 
                        placeholder="10-digit number" 
                        value={formData.phoneNumber}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, '').slice(0, 10);
                          setFormData({...formData, phoneNumber: val});
                        }}
                        disabled={otpSent}
                        className="bg-neutral-50 border-neutral-200 focus:bg-white transition-all"
                      />
                      {!otpSent && (
                        <Button 
                          variant="outline" 
                          onClick={handleSendOtp} 
                          disabled={formData.phoneNumber.length !== 10}
                          className="shrink-0 border-primary text-primary hover:bg-primary/5"
                        >
                          Send OTP
                        </Button>
                      )}
                    </div>
                  </div>

                  {otpSent && !isOtpVerified && (
                    <motion.div 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="space-y-2"
                    >
                      <div className="flex justify-between items-center">
                        <label className="text-sm font-medium text-neutral-700">Enter 6-digit OTP</label>
                        <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded">DEMO CODE: 123456</span>
                      </div>
                      <div className="flex gap-2">
                        <Input 
                          placeholder="000000" 
                          maxLength={6}
                          value={formData.otp}
                          onChange={(e) => setFormData({...formData, otp: e.target.value.replace(/\D/g, '')})}
                          className="text-center tracking-[0.5em] font-bold text-2xl bg-neutral-50 border-neutral-200"
                        />
                        <Button onClick={handleVerifyOtp} disabled={formData.otp.length < 6}>
                          Verify
                        </Button>
                      </div>
                      {otpError && <p className="text-xs text-destructive font-medium">{otpError}</p>}
                      <p className="text-xs text-emerald-600 flex items-center gap-1 font-medium">
                        <CheckCircle2 className="w-3 h-3" /> OTP sent successfully to {formData.phoneNumber}
                      </p>
                    </motion.div>
                  )}

                  {isOtpVerified && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="p-4 bg-emerald-50 border border-emerald-100 rounded-xl flex items-center gap-3"
                    >
                      <div className="p-2 bg-emerald-500 text-white rounded-full">
                        <CheckCircle2 className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-emerald-900">Phone Verified</p>
                        <p className="text-xs text-emerald-700">Your account is now secure.</p>
                      </div>
                    </motion.div>
                  )}

                  {registrationError && (
                    <div className="p-3 bg-destructive/10 text-destructive text-xs rounded-lg border border-destructive/20 font-medium">
                      {registrationError}
                    </div>
                  )}

                  <div className="flex gap-3 pt-4">
                    <Button variant="ghost" className="flex-1 text-neutral-500" onClick={() => setStep(1)}>Back</Button>
                    <Button 
                      className="flex-[2] py-6 text-lg" 
                      onClick={handleComplete}
                      disabled={loading || !isOtpVerified || isSuccess}
                    >
                      {loading ? 'Saving Profile...' : isSuccess ? 'Redirecting...' : 'Complete Registration'}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </CardContent>
          <div className="p-4 bg-neutral-50 border-t border-neutral-100 text-center">
            <p className="text-[10px] text-neutral-400 uppercase font-bold tracking-widest">EduSync Pro Security Protocol</p>
          </div>
        </Card>
      </motion.div>
    </div>
  );
}
