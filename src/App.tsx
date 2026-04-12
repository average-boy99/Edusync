/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, onSnapshot, setDoc, getDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import { UserProfile } from './types';

// Pages (to be created)
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Attendance from './pages/Attendance';
import Exams from './pages/Exams';
import QuestionPapers from './pages/QuestionPapers';
import Classrooms from './pages/Classrooms';
import CompleteProfile from './pages/CompleteProfile';
import Layout from './components/Layout';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubscribeProfile: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      // Clean up previous profile listener if any
      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = null;
      }

      if (firebaseUser) {
        setUser(firebaseUser);
        const userRef = doc(db, 'users', firebaseUser.uid);
        
        // Use onSnapshot for real-time profile updates
        unsubscribeProfile = onSnapshot(userRef, async (docSnap) => {
          if (docSnap.exists()) {
            setProfile(docSnap.data() as UserProfile);
            setLoading(false);
          } else {
            // New user initialization
            try {
              const newProfile: UserProfile = {
                uid: firebaseUser.uid,
                name: firebaseUser.displayName || 'New User',
                email: firebaseUser.email || '',
                role: 'student',
                semester: '1',
                isProfileComplete: false,
              };
              await setDoc(userRef, newProfile);
              // setProfile will be called by the next onSnapshot trigger
            } catch (error) {
              handleFirestoreError(error, OperationType.CREATE, `users/${firebaseUser.uid}`);
              setLoading(false);
            }
          }
        }, (error) => {
          handleFirestoreError(error, OperationType.GET, `users/${firebaseUser.uid}`);
          setLoading(false);
        });
      } else {
        setUser(null);
        setProfile(null);
        setLoading(false);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeProfile) unsubscribeProfile();
    };
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-neutral-50">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
      </div>
    );
  }

  const isProfileComplete = profile?.isProfileComplete === true;

  return (
    <Router>
      <Routes>
        <Route path="/login" element={!user ? <Login /> : <Navigate to="/" />} />
        
        <Route 
          path="/complete-profile" 
          element={user && !isProfileComplete ? <CompleteProfile profile={profile} /> : <Navigate to="/" />} 
        />

        <Route
          path="/"
          element={
            user ? (
              isProfileComplete ? (
                <Layout profile={profile} />
              ) : (
                <Navigate to="/complete-profile" />
              )
            ) : (
              <Navigate to="/login" />
            )
          }
        >
          <Route index element={<Dashboard profile={profile} />} />
          <Route path="classrooms" element={<Classrooms profile={profile} />} />
          <Route 
            path="attendance" 
            element={profile?.role !== 'student' ? <Attendance profile={profile} /> : <Navigate to="/" />} 
          />
          <Route path="exams" element={<Exams profile={profile} />} />
          <Route path="papers" element={<QuestionPapers profile={profile} />} />
        </Route>
      </Routes>
    </Router>
  );
}

