import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { CssBaseline, GlobalStyles, ThemeProvider, createTheme } from '@mui/material';
import { AuthProvider, RequireAuth } from './auth/AuthContext';
import { Layout } from './components/Layout';
import LoginPage from './pages/LoginPage';
import CustomerPortalPage from './pages/CustomerPortalPage';
import SlaPage from './pages/SlaPage';
import DashboardPage from './pages/DashboardPage';
import TicketsPage from './pages/TicketsPage';
import NewTicketPage from './pages/NewTicketPage';
import TicketDetailPage from './pages/TicketDetailPage';
import CustomersPage from './pages/CustomersPage';
import CustomerDetailPage from './pages/CustomerDetailPage';
import SparesPage from './pages/SparesPage';
import UsersPage from './pages/UsersPage';
import InvoicesPage from './pages/InvoicesPage';
import InvoiceDetailPage from './pages/InvoiceDetailPage';
import NewSalesInvoicePage from './pages/NewSalesInvoicePage';
import MyInvoicesPage from './pages/MyInvoicesPage';
import ReportsPage from './pages/ReportsPage';
import TadaListPage from './pages/TadaListPage';
import TadaDetailPage from './pages/TadaDetailPage';
import TadaPolicyPage from './pages/TadaPolicyPage';
import AmcPage from './pages/AmcPage';
import MyBranchesPage from './pages/MyBranchesPage';
import DealersPage from './pages/DealersPage';
import PurchasesPage from './pages/PurchasesPage';
import NewPurchasePage from './pages/NewPurchasePage';
import EstimatesPage from './pages/EstimatesPage';
import NewEstimatePage from './pages/NewEstimatePage';
import EstimateDetailPage from './pages/EstimateDetailPage';
import AuditLogPage from './pages/AuditLogPage';
import RoleAccessPage from './pages/RoleAccessPage';
import TicketReceiptPage from './pages/TicketReceiptPage';
import { CollectionsPage, ReimbursementsPage } from './pages/MoneyPages';
import ServiceCentresPage from './pages/ServiceCentresPage';
import VisitsPage from './pages/VisitsPage';
import RatingsPage from './pages/RatingsPage';

const INK = '#1E293B';
const LINE = '#DDE6EE';

const theme = createTheme({
  palette: {
    primary: { main: '#0093CB', dark: '#0077A8', light: '#33A9D8', contrastText: '#fff' },
    secondary: { main: '#102A43' },
    success: { main: '#2e7d32' },
    warning: { main: '#d97706' },
    error: { main: '#d32f2f' },
    info: { main: '#0277bd' },
    background: { default: '#F3F7FA', paper: '#ffffff' },
    text: { primary: INK, secondary: '#52627A' },
    divider: LINE,
  },
  shape: { borderRadius: 10 },
  typography: {
    fontFamily: '"Inter", "Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif',
    fontSize: 14,
    h4: { fontWeight: 700, letterSpacing: '-0.01em' },
    h5: { fontWeight: 700, fontSize: '1.45rem', letterSpacing: '-0.01em' },
    h6: { fontWeight: 650, fontSize: '1.02rem' },
    subtitle2: { fontWeight: 600 },
    overline: { fontWeight: 600, letterSpacing: '0.06em', lineHeight: 1.8 },
    button: { textTransform: 'none', fontWeight: 600 },
  },
  components: {
    MuiCssBaseline: { styleOverrides: { body: { WebkitFontSmoothing: 'antialiased' } } },
    MuiCard: {
      defaultProps: { variant: 'outlined' },
      styleOverrides: { root: { borderColor: LINE, boxShadow: '0 1px 2px rgba(16,24,40,0.04)' } },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { borderRadius: 8, paddingInline: 16 }, sizeSmall: { paddingInline: 10 } },
    },
    MuiIconButton: { styleOverrides: { root: { borderRadius: 8 } } },
    MuiTextField: { defaultProps: { size: 'small' } },
    MuiFormControl: { defaultProps: { size: 'small' } },
    MuiOutlinedInput: { styleOverrides: { root: { backgroundColor: '#fff' } } },
    MuiTable: { defaultProps: { size: 'small' } },
    MuiTableCell: {
      styleOverrides: {
        root: { borderColor: LINE, paddingBlock: 9 },
        head: { fontWeight: 600, fontSize: '0.78rem', color: '#3E4E63', backgroundColor: '#F3F7FA', whiteSpace: 'nowrap', textTransform: 'uppercase', letterSpacing: '0.03em' },
      },
    },
    MuiTableRow: { styleOverrides: { root: { '&.MuiTableRow-hover:hover': { backgroundColor: '#EAF7FC' }, '&:last-child td': { borderBottom: 0 } } } },
    MuiTablePagination: { styleOverrides: { root: { borderTop: `1px solid ${LINE}` } } },
    MuiChip: { styleOverrides: { root: { fontWeight: 600 } } },
    MuiAlert: { styleOverrides: { root: { borderRadius: 10 } } },
    MuiDialog: { styleOverrides: { paper: { borderRadius: 14 } } },
    MuiDialogTitle: { styleOverrides: { root: { fontWeight: 700, fontSize: '1.1rem' } } },
    MuiTab: { styleOverrides: { root: { textTransform: 'none', fontWeight: 600 } } },
    MuiTooltip: { styleOverrides: { tooltip: { fontSize: '0.78rem' } } },
  },
});

export default function App() {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <GlobalStyles
        styles={{
          '@media print': {
            '.no-print': { display: 'none !important' },
            '*': { WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }, // keep the colours on invoices and estimates
            body: { background: '#fff' },
            main: { padding: '0 !important' },
          },
        }}
      />
      <AuthProvider>
        <BrowserRouter basename="/Service-Management-System">
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/customer" element={<CustomerPortalPage />} />
            <Route element={<RequireAuth><Layout /></RequireAuth>}>
              <Route index element={<DashboardPage />} />
              <Route path="tickets" element={<TicketsPage />} />
              <Route path="tickets/new" element={<RequireAuth module="newTicket"><NewTicketPage /></RequireAuth>} />
              <Route path="tickets/:id" element={<TicketDetailPage />} />
              <Route path="tickets/:id/receipt" element={<TicketReceiptPage />} />
              <Route path="collections" element={<RequireAuth module="collections"><CollectionsPage /></RequireAuth>} />
              <Route path="reimbursements" element={<RequireAuth module="reimbursements"><ReimbursementsPage /></RequireAuth>} />
              <Route path="service-centres" element={<RequireAuth module="serviceCentres"><ServiceCentresPage /></RequireAuth>} />
              <Route path="ratings" element={<RequireAuth module="ratings"><RatingsPage /></RequireAuth>} />
              <Route path="visits" element={<RequireAuth module="visits"><VisitsPage /></RequireAuth>} />
              <Route path="customers" element={<RequireAuth module="customers"><CustomersPage /></RequireAuth>} />
              <Route path="customers/:id" element={<RequireAuth module="customers"><CustomerDetailPage /></RequireAuth>} />
              <Route path="spares" element={<RequireAuth module="spares"><SparesPage /></RequireAuth>} />
              <Route path="dealers" element={<RequireAuth module="dealers"><DealersPage /></RequireAuth>} />
              <Route path="purchases" element={<RequireAuth module="purchases"><PurchasesPage /></RequireAuth>} />
              <Route path="purchases/new" element={<RequireAuth module="purchases"><NewPurchasePage /></RequireAuth>} />
              <Route path="estimates" element={<RequireAuth module="estimates"><EstimatesPage /></RequireAuth>} />
              <Route path="estimates/new" element={<RequireAuth module="estimates"><NewEstimatePage /></RequireAuth>} />
              <Route path="estimates/:id/edit" element={<RequireAuth module="estimates"><NewEstimatePage /></RequireAuth>} />
              <Route path="estimates/:id" element={<RequireAuth module="estimates"><EstimateDetailPage /></RequireAuth>} />
              <Route path="invoices" element={<RequireAuth module="invoices"><InvoicesPage /></RequireAuth>} />
              <Route path="invoices/new" element={<RequireAuth module="invoices"><NewSalesInvoicePage /></RequireAuth>} />
              <Route path="invoices/:id/edit" element={<RequireAuth module="invoices"><NewSalesInvoicePage /></RequireAuth>} />
              <Route path="invoices/:id" element={<InvoiceDetailPage />} />
              <Route path="my-invoices" element={<RequireAuth module="myInvoices"><MyInvoicesPage /></RequireAuth>} />
              <Route path="my-branches" element={<RequireAuth module="myBranches"><MyBranchesPage /></RequireAuth>} />
              <Route path="amc" element={<RequireAuth module="amc"><AmcPage /></RequireAuth>} />
              <Route path="reports" element={<RequireAuth module="reports"><ReportsPage /></RequireAuth>} />
              <Route path="tada" element={<RequireAuth module="tada"><TadaListPage /></RequireAuth>} />
              <Route path="tada/:id" element={<RequireAuth module="tada"><TadaDetailPage /></RequireAuth>} />
              <Route path="sla" element={<RequireAuth roles={['SUPER_ADMIN']}><SlaPage /></RequireAuth>} />
              <Route path="tada-policy" element={<RequireAuth roles={['SUPER_ADMIN']}><TadaPolicyPage /></RequireAuth>} />
              <Route path="users" element={<RequireAuth roles={['SUPER_ADMIN']}><UsersPage /></RequireAuth>} />
              <Route path="role-access" element={<RequireAuth roles={['SUPER_ADMIN']}><RoleAccessPage /></RequireAuth>} />
              <Route path="audit" element={<RequireAuth roles={['SUPER_ADMIN']}><AuditLogPage /></RequireAuth>} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
