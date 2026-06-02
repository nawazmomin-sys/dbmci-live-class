import React, { createContext, useState, useEffect } from 'react';

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  // Hardcoded dummy user to bypass login screen
  const [user, setUser] = useState({ id: 'dummy_faculty_id', name: 'Professor Admin', email: 'admin@faculty.edu' });

  const loginUser = (data) => {
    setUser(data.faculty);
  };

  const logoutUser = () => {
    // Disable logout functionality since we are bypassing login
    console.log("Logout disabled in login-bypass mode");
  };

  return (
    <AuthContext.Provider value={{ user, loginUser, logoutUser }}>
      {children}
    </AuthContext.Provider>
  );
};
