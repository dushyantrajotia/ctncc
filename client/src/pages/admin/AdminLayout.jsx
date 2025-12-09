import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useNavigate } from 'react-router-dom';
import { AdminSidebar } from '../../components/Sidebar.jsx';
import AdminHome from './AdminHome.jsx';
import AdminClassAttendance from './AdminClassAttendance.jsx';
import AdminEventAttendance from './AdminEventAttendance.jsx';
import AdminMarkClass from './AdminMarkClass.jsx';
import AdminMarkEvent from './AdminMarkEvent.jsx';
import AdminExportPresent from './AdminExportPresent.jsx';
import AdminExportAbsent from './AdminExportAbsent.jsx';
import AdminDetained from './AdminDetained.jsx';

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
  else if (active === 'export-present') content = <AdminExportPresent />;
  else if (active === 'export-absent') content = <AdminExportAbsent />;
  else if (active === 'detained') content = <AdminDetained />;

  return (
    <div className="main-layout">
      <AdminSidebar activeKey={active} onSelect={setActive} />
      <div className="content">
        <div className="page-header">
          <img src="/ncc_logo.png" alt="NCC" />
          <div className="page-header-title">
            <h1>CT UNIVERSITY - NCC</h1>
            <p>Admin Panel</p>
          </div>
          <img src="/ct_university.png" alt="CT University" />
        </div>

        {content}
      </div>
    </div>
  );
}
