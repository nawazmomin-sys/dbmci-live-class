const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export const login = async (email, password) => {
  const res = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  if (!res.ok) throw new Error('Login failed');
  return res.json();
};

export const fetchActiveClass = async (facultyId) => {
  const res = await fetch(`${API_URL}/class/${facultyId}/active`);
  if (!res.ok) throw new Error('Failed to fetch class');
  return res.json();
};

export const startClass = async (facultyId, title) => {
  const res = await fetch(`${API_URL}/class`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ facultyId, title })
  });
  return res.json();
};

export const fetchPolls = async (classId) => {
  const res = await fetch(`${API_URL}/poll/${classId}/active`);
  return res.json();
};

export const createPoll = async (classId, question, options) => {
  const res = await fetch(`${API_URL}/poll`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ classId, question, options })
  });
  return res.json();
};

export const createQuiz = async (classId, title, questions) => {
  const res = await fetch(`${API_URL}/quiz`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ classId, title, questions })
  });
  return res.json();
};

export const fetchChat = async (classId) => {
  const res = await fetch(`${API_URL}/chat/${classId}`);
  return res.json();
};
