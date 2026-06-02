import React, { createContext, useState, useEffect, useContext } from 'react';
import { AuthContext } from './AuthContext';
import * as api from '../services/api';
import socket from '../services/socket';

export const ClassContext = createContext();

export const ClassProvider = ({ children }) => {
  const [activeClass, setActiveClass] = useState({ _id: 'mock_class_1', title: 'Live Session' });
  
  return (
    <ClassContext.Provider value={{ activeClass, loading: false, setActiveClass }}>
      {children}
    </ClassContext.Provider>
  );
};
