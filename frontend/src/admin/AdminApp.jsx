import React from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AdminProvider, useAdmin } from './AdminContext';
import AdminLayout from './AdminLayout';
import AdminLogin from './AdminLogin';
import Dashboard from './dashboard/Dashboard';
import SareeList from './sarees/SareeList';
import SareeEditor from './sarees/SareeEditor';
import MediaLibrary from './images/MediaLibrary';
import PricesDiscounts from './prices/PricesDiscounts';
import Collections from './collections/Collections';
import OrderList from './orders/OrderList';
import OrderDetail from './orders/OrderDetail';
import Invoice from './orders/Invoice';
import Complaints from './complaints/Complaints';
import Cancellations from './cancellations/Cancellations';
import Customers from './customers/Customers';
import CustomerDetail from './customers/CustomerDetail';
import Homepage from './homepage/Homepage';
import Reels from './homepage/Reels';
import Admins from './settings/Admins';
import Contact from './settings/Contact';
import MyAccount from './settings/MyAccount';
import './admin.css';

function Protected({ children }) {
  const { loading, admin } = useAdmin();
  const loc = useLocation();
  if (loading) return <p className="adm-loading">Checking your admin session…</p>;
  if (!admin) return <Navigate to={`/admin/login?next=${encodeURIComponent(loc.pathname)}`} replace />;
  return children;
}

export default function AdminApp() {
  return (
    <AdminProvider>
      <Routes>
        <Route path="login" element={<AdminLogin />} />
        <Route path="orders/:id/invoice" element={<Protected><Invoice /></Protected>} />
        <Route element={<Protected><AdminLayout /></Protected>}>
          <Route index element={<Dashboard />} />
          <Route path="sarees" element={<SareeList />} />
          <Route path="sarees/new" element={<SareeEditor />} />
          <Route path="sarees/:id" element={<SareeEditor />} />
          <Route path="images" element={<MediaLibrary />} />
          <Route path="prices" element={<PricesDiscounts />} />
          <Route path="collections" element={<Collections />} />
          <Route path="orders" element={<OrderList />} />
          <Route path="orders/:id" element={<OrderDetail />} />
          <Route path="complaints" element={<Complaints />} />
          <Route path="cancellations" element={<Cancellations />} />
          <Route path="customers" element={<Customers />} />
          <Route path="customers/:uid" element={<CustomerDetail />} />
          <Route path="homepage" element={<Homepage />} />
          <Route path="homepage/reels" element={<Reels />} />
          <Route path="settings/admins" element={<Admins />} />
          <Route path="settings/contact" element={<Contact />} />
          <Route path="settings/account" element={<MyAccount />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Route>
      </Routes>
    </AdminProvider>
  );
}
