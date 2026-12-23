import { Navigate, Route, Routes, useLocation } from 'react-router';
import Layout from './components/Layout.jsx';
import { Loading, PageTitle } from './components/ui.jsx';
import { homeFor, useAuth } from './lib/auth.jsx';
import Home from './pages/Home.jsx';
import { Register, SignIn } from './pages/SignIn.jsx';
import MyApplications from './pages/MyApplications.jsx';
import StartApplication from './pages/StartApplication.jsx';
import ApplicationForm from './pages/ApplicationForm.jsx';
import ApplicationDetail from './pages/ApplicationDetail.jsx';
import CaseQueue from './pages/CaseQueue.jsx';
import CaseDetail from './pages/CaseDetail.jsx';
import AuditLog from './pages/AuditLog.jsx';

/** Decides which page to show. The API makes the real access decision on every request. */
function Only({ allow, children }) {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to="/sign-in" replace state={{ from: location.pathname }} />;
  if (user.role !== allow) return <Navigate to={homeFor(user)} replace />;
  return children;
}

function SignedOutOnly({ children }) {
  const { user } = useAuth();
  const from = useLocation().state?.from;
  return user ? <Navigate to={from || homeFor(user)} replace /> : children;
}

const applicant = (page) => <Only allow="applicant">{page}</Only>;
const caseworker = (page) => <Only allow="caseworker">{page}</Only>;

export default function App() {
  const { loading } = useAuth();
  const { pathname } = useLocation();
  return (
    <Layout>
      {loading ? <Loading /> : (
        // The key remounts the page on navigation, so its heading takes focus each time.
        <Routes key={pathname}>
          <Route path="/" element={<Home />} />
          <Route path="/sign-in" element={<SignedOutOnly><SignIn /></SignedOutOnly>} />
          <Route path="/register" element={<SignedOutOnly><Register /></SignedOutOnly>} />
          <Route path="/applications" element={applicant(<MyApplications />)} />
          <Route path="/apply" element={applicant(<StartApplication />)} />
          <Route path="/applications/:id" element={applicant(<ApplicationDetail />)} />
          <Route path="/applications/:id/edit" element={applicant(<ApplicationForm />)} />
          <Route path="/cases" element={caseworker(<CaseQueue />)} />
          <Route path="/cases/:id" element={caseworker(<CaseDetail />)} />
          <Route path="/audit" element={caseworker(<AuditLog />)} />
          <Route path="*" element={<><PageTitle>Page not found</PageTitle><p>Check the address, or use the links at the top of the page.</p></>} />
        </Routes>
      )}
    </Layout>
  );
}
