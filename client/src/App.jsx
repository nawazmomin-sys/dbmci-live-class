import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import LiveStudio from './views/LiveStudio';
import StudentDashboard from './views/StudentDashboard';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LiveStudio />} />
        <Route path="/student" element={<StudentDashboard />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
