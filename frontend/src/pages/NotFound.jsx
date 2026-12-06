import React from 'react';
import { Link } from 'react-router-dom';
import Page from '../components/Layout';

export default function NotFound() {
  return <Page title="Not found"><div className="empty" style={{ marginTop: 30 }}><h1>Page not found</h1><p className="muted">That page doesn’t exist.</p><Link className="btn" to="/">Back to the shop</Link></div></Page>;
}
