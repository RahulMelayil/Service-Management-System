import { Fragment, useState, type ElementType } from 'react';
import { Link as RouterLink, Outlet, useLocation, useNavigate } from 'react-router';
import {
  AppBar, Avatar, Box, Button, Divider, Drawer, IconButton, List, ListItemButton, ListItemIcon, ListItemText, ListSubheader, Menu, MenuItem, Toolbar, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import PeopleOutlineIcon from '@mui/icons-material/PeopleOutline';
import RequestQuoteOutlinedIcon from '@mui/icons-material/RequestQuoteOutlined';
import TimerOutlinedIcon from '@mui/icons-material/TimerOutlined';
import AccountBalanceWalletOutlinedIcon from '@mui/icons-material/AccountBalanceWalletOutlined';
import PriceCheckOutlinedIcon from '@mui/icons-material/PriceCheckOutlined';
import BuildCircleOutlinedIcon from '@mui/icons-material/BuildCircleOutlined';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import EventRepeatOutlinedIcon from '@mui/icons-material/EventRepeatOutlined';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import ShoppingCartOutlinedIcon from '@mui/icons-material/ShoppingCartOutlined';
import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined';
import DirectionsCarOutlinedIcon from '@mui/icons-material/DirectionsCarOutlined';
import BusinessOutlinedIcon from '@mui/icons-material/BusinessOutlined';
import ManageAccountsOutlinedIcon from '@mui/icons-material/ManageAccountsOutlined';
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined';
import AdminPanelSettingsOutlinedIcon from '@mui/icons-material/AdminPanelSettingsOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import KeyOutlinedIcon from '@mui/icons-material/KeyOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import { useAuth } from '../auth/AuthContext';
import { NAV, type NavGroup } from '../nav';
import { label } from '../utils/format';
import { NotificationBell } from './NotificationBell';
import { AlertsBell, AlertsPopup, AlertsProvider } from './alerts';
import { ChangePasswordDialog } from './ChangePasswordDialog';

import StarBorderIcon from '@mui/icons-material/StarBorder';

const DRAWER = 244;
const SIDEBAR_BG = 'linear-gradient(180deg, #102A43 0%, #0d3552 100%)';

const ICONS: Record<string, ElementType> = {
  dashboard: DashboardOutlinedIcon, tickets: ConfirmationNumberOutlinedIcon, add: AddCircleOutlineIcon, customers: PeopleOutlineIcon,
  estimates: RequestQuoteOutlinedIcon, invoices: ReceiptLongOutlinedIcon, amc: EventRepeatOutlinedIcon, spares: Inventory2OutlinedIcon,
  dealers: LocalShippingOutlinedIcon, purchases: ShoppingCartOutlinedIcon, reports: AssessmentOutlinedIcon, tada: DirectionsCarOutlinedIcon,
  branches: BusinessOutlinedIcon, users: ManageAccountsOutlinedIcon, policy: PaymentsOutlinedIcon, access: AdminPanelSettingsOutlinedIcon, audit: HistoryOutlinedIcon,
  sla: TimerOutlinedIcon, wallet: AccountBalanceWalletOutlinedIcon, claims: PriceCheckOutlinedIcon, centres: BuildCircleOutlinedIcon, visits: PlaceOutlinedIcon, ratings: StarBorderIcon,
};

/** The company logo (web/public/logo.png) on a white plate; the app name stands in until the file is added. */
function SidebarBrand() {
  const [missing, setMissing] = useState(false);
  if (missing) return <Typography variant="h6" noWrap sx={{ color: '#fff', fontSize: '1.05rem' }}>ServiceDesk Pro</Typography>;
  return (
    <Box sx={{ bgcolor: '#fff', borderRadius: 1.5, px: 1, py: 0.5, display: 'flex' }}>
      <Box component="img"src={`${import.meta.env.BASE_URL}logo.png`} alt="Company logo" onError={() => setMissing(true)} sx={{ height: 30, maxWidth: 170, objectFit: 'contain', display: 'block' }} />
    </Box>
  );
}

const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';

export function Layout() {
  const { user, logout, hasModule } = useAuth();
  const theme = useTheme();
  const desktop = useMediaQuery(theme.breakpoints.up('md'));
  const [open, setOpen] = useState(false);
  const [menuEl, setMenuEl] = useState<HTMLElement | null>(null);
  const [pwOpen, setPwOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const visible = NAV.filter((n) => (n.adminOnly ? user?.role === 'SUPER_ADMIN' : n.module ? hasModule(n.module) : true));
  const groups = [...new Set(visible.map((n) => n.group))] as NavGroup[];
  const isActive = (path: string) => (path === '/' ? location.pathname === '/' : location.pathname === path || location.pathname.startsWith(`${path}/`));
  // "New request" lives under /tickets, so the longest matching path is the one to highlight
  const activePath = visible.filter((n) => isActive(n.path)).sort((a, b) => b.path.length - a.path.length)[0]?.path;

  const sidebar = (
    <Box sx={{ height: '100%', background: SIDEBAR_BG, color: '#BCD3E3', display: 'flex', flexDirection: 'column' }}>
      <Toolbar sx={{ gap: 1.25 }}>
        <SidebarBrand />
      </Toolbar>
      <Divider sx={{ borderColor: 'rgba(255,255,255,0.08)' }} />
      <List sx={{ flexGrow: 1, overflowY: 'auto', px: 1.25, py: 1 }}>
        {groups.map((g) => (
          <Fragment key={g}>
            {g !== 'Main' && (
              <ListSubheader disableSticky sx={{ bgcolor: 'transparent', color: '#7F9BB3', fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.09em', textTransform: 'uppercase', lineHeight: '30px', mt: 1.5, px: 1.5 }}>
                {g}
              </ListSubheader>
            )}
            {visible.filter((n) => n.group === g).map((n) => {
              const Icon = ICONS[n.icon] ?? DashboardOutlinedIcon;
              const active = n.path === activePath;
              return (
                <ListItemButton
                  key={n.path}
                  component={RouterLink}
                  to={n.path}
                  selected={active}
                  onClick={() => setOpen(false)}
                  sx={{
                    borderRadius: 1.5, mb: 0.25, py: 0.85, color: active ? '#fff' : '#BCD3E3',
                    '&.Mui-selected': { bgcolor: 'rgba(255,255,255,0.12)', boxShadow: 'inset 3px 0 0 #33B5E5' },
                    '&.Mui-selected:hover, &:hover': { bgcolor: 'rgba(255,255,255,0.08)' },
                  }}
                >
                  <ListItemIcon sx={{ minWidth: 36, color: active ? '#7fd4f2' : '#7F9BB3' }}><Icon fontSize="small" /></ListItemIcon>
                  <ListItemText primary={n.label} slotProps={{ primary: { fontSize: '0.9rem', fontWeight: active ? 650 : 500 } }} />
                </ListItemButton>
              );
            })}
          </Fragment>
        ))}
      </List>
    </Box>
  );

  return (
    <AlertsProvider>
      <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
        <AppBar
          className="no-print"
          position="fixed"
          color="inherit"
          elevation={0}
          sx={{ zIndex: (t) => t.zIndex.drawer + 1, borderBottom: '1px solid', borderColor: 'divider', bgcolor: '#fff', color: 'text.primary' }}
        >
          <Toolbar sx={{ gap: 0.5 }}>
            {!desktop && (
              <IconButton color="inherit" edge="start" onClick={() => setOpen(true)} sx={{ mr: 1 }} aria-label="Menu"><MenuIcon /></IconButton>
            )}
            <Typography variant="h6" sx={{ flexGrow: 1, display: { xs: 'block', md: 'none' } }} noWrap>ServiceDesk Pro</Typography>
            <Box sx={{ flexGrow: 1, display: { xs: 'none', md: 'block' } }} />
            <AlertsBell />
            <NotificationBell />
            <Button color="inherit" onClick={(e) => setMenuEl(e.currentTarget)} sx={{ ml: 1, gap: 1, textAlign: 'left', px: 1 }} aria-label="Account">
              <Avatar sx={{ width: 34, height: 34, bgcolor: 'primary.main', fontSize: '0.85rem', fontWeight: 700 }}>{initials(user?.name)}</Avatar>
              <Box sx={{ display: { xs: 'none', sm: 'block' }, lineHeight: 1.2 }}>
                <Typography variant="body2" fontWeight={650} noWrap>{user?.name}</Typography>
                <Typography variant="caption" color="text.secondary">{label(user?.role ?? '')}</Typography>
              </Box>
            </Button>
            <Menu anchorEl={menuEl} open={!!menuEl} onClose={() => setMenuEl(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
              <Box sx={{ px: 2, py: 1 }}>
                <Typography variant="body2" fontWeight={650}>{user?.name}</Typography>
                <Typography variant="caption" color="text.secondary">{user?.mobile}{user?.email ? ` · ${user.email}` : ''}</Typography>
              </Box>
              <Divider />
              <MenuItem onClick={() => { setMenuEl(null); setPwOpen(true); }}>
                <ListItemIcon><KeyOutlinedIcon fontSize="small" /></ListItemIcon>Change password
              </MenuItem>
              <MenuItem onClick={() => { setMenuEl(null); const customer = user?.role === 'CUSTOMER'; logout(); navigate(customer ? '/customer' : '/login'); }}>
                <ListItemIcon><LogoutOutlinedIcon fontSize="small" /></ListItemIcon>Sign out
              </MenuItem>
            </Menu>
          </Toolbar>
        </AppBar>

        <Drawer
          className="no-print"
          variant={desktop ? 'permanent' : 'temporary'}
          open={desktop || open}
          onClose={() => setOpen(false)}
          sx={{ width: DRAWER, flexShrink: 0, '& .MuiDrawer-paper': { width: DRAWER, boxSizing: 'border-box', border: 0, background: SIDEBAR_BG } }}
        >
          {sidebar}
        </Drawer>

        <Box component="main" sx={{ flexGrow: 1, p: { xs: 2, md: 3 }, minWidth: 0, maxWidth: 1500 }}>
          <Toolbar className="no-print" />
          <AlertsPopup />
          <Outlet />
        </Box>
      </Box>
      <ChangePasswordDialog open={pwOpen} onClose={() => setPwOpen(false)} />
    </AlertsProvider>
  );
}
