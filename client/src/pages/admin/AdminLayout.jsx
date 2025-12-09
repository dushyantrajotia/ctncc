import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useNavigate } from 'react-router-dom';
import { AdminSidebar } from '../../components/Sidebar.jsx';
import AdminHome from './AdminHome.jsx';
import AdminClassAttendance from './AdminClassAttendance.jsx';
import AdminEventAttendance from './AdminEventAttendance.jsx';
import AdminMarkClass from './AdminMarkClass.jsx';
import AdminMarkEvent from './AdminMarkEvent.jsx';

export default function AdminLayout() {
  const { role } = useAuth();
  const [active, setActive] = useState('home');
  const navigate = useNavigate();

  if (role !== 'admin') {
    navigate('/login');
    return null;
  }

  let content = null;
  if (active === 'home') content = <AdminHome />;
  else if (active === 'attendance-class') content = <AdminClassAttendance />;
  else if (active === 'attendance-events') content = <AdminEventAttendance />;
  else if (active === 'mark-class') content = <AdminMarkClass />;
  else if (active === 'mark-events') content = <AdminMarkEvent />;

  return (
    <div className="main-layout">
      <AdminSidebar activeKey={active} onSelect={setActive} />
      <div className="content">{content}</div>
    </div>
  );
}
