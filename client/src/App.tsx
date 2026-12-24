import { Route, Routes } from 'react-router-dom';
import { ProtectedLayout } from './components/Layout';
import Landing from './pages/Landing';
import Auth from './pages/Auth';
import RideFeed from './pages/RideFeed';
import PostRide from './pages/PostRide';
import RideDetail from './pages/RideDetail';
import MyRides from './pages/MyRides';
import Pings from './pages/Pings';
import Analytics from './pages/Analytics';
import Profile from './pages/Profile';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/auth" element={<Auth />} />
      <Route element={<ProtectedLayout />}>
        <Route path="/feed" element={<RideFeed />} />
        <Route path="/rides/new" element={<PostRide />} />
        <Route path="/rides/:id" element={<RideDetail />} />
        <Route path="/my-rides" element={<MyRides />} />
        <Route path="/pings" element={<Pings />} />
        <Route path="/analytics" element={<Analytics />} />
        <Route path="/profile" element={<Profile />} />
      </Route>
      <Route path="*" element={<div className="p-10 text-center text-slate-500">Page not found</div>} />
    </Routes>
  );
}
