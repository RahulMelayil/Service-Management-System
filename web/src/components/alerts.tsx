import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import {
  Badge, Box, Button, Card, CardContent, Dialog, DialogActions, DialogContent, DialogTitle, Divider, IconButton, List, ListItemButton, ListItemIcon, ListItemText, Popover, Tooltip, Typography,
} from '@mui/material';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { api } from '../api/client';
import type { AppAlert } from '../api/types';

const REFRESH_MS = 5 * 60_000;
const SEEN_KEY = 'sd.alertsSeen';

const COLOR = { error: 'error.main', warning: 'warning.main', info: 'info.main' } as const;
const ICON = { error: ErrorOutlineIcon, warning: WarningAmberOutlinedIcon, info: InfoOutlinedIcon } as const;

interface AlertsState { alerts: AppAlert[]; loaded: boolean; reload: () => void }
const Ctx = createContext<AlertsState>({ alerts: [], loaded: false, reload: () => undefined });
export const useAlerts = () => useContext(Ctx);

/** Fetches what needs attention, and keeps it fresh: every few minutes and whenever the tab is brought back. */
export function AlertsProvider({ children }: { children: ReactNode }) {
  const [alerts, setAlerts] = useState<AppAlert[]>([]);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(() => {
    api.get<AppAlert[]>('/alerts').then((r) => { setAlerts(r.data); setLoaded(true); }).catch(() => undefined);
  }, []);

  useEffect(() => {
    reload();
    const t = setInterval(reload, REFRESH_MS);
    const onFocus = () => { if (document.visibilityState === 'visible') reload(); };
    document.addEventListener('visibilitychange', onFocus);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onFocus); };
  }, [reload]);

  return <Ctx.Provider value={{ alerts, loaded, reload }}>{children}</Ctx.Provider>;
}

function Row({ a, onGo }: { a: AppAlert; onGo: (link: string) => void }) {
  const Icon = ICON[a.severity];
  return (
    <ListItemButton onClick={() => onGo(a.link)} sx={{ alignItems: 'flex-start', borderRadius: 1 }}>
      <ListItemIcon sx={{ minWidth: 36, mt: 0.5, color: COLOR[a.severity] }}><Icon fontSize="small" /></ListItemIcon>
      <ListItemText
        primary={<Box sx={{ display: 'flex', gap: 1, alignItems: 'baseline' }}><b>{a.title}</b></Box>}
        secondary={a.detail}
        slotProps={{ primary: { variant: 'body2' }, secondary: { variant: 'caption' } }}
      />
    </ListItemButton>
  );
}

/** The bell in the top bar: a count, and the list when clicked. */
export function AlertsBell() {
  const { alerts, reload } = useAlerts();
  const navigate = useNavigate();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const hasError = alerts.some((a) => a.severity === 'error');

  return (
    <>
      <Tooltip title={alerts.length ? `${alerts.length} thing${alerts.length > 1 ? 's' : ''} need attention` : 'Nothing needs attention'}>
        <IconButton color="inherit" onClick={(e) => { reload(); setAnchor(e.currentTarget); }} aria-label="Alerts">
          <Badge badgeContent={alerts.length} color={hasError ? 'error' : 'warning'} max={99}>
            <NotificationsActiveOutlinedIcon />
          </Badge>
        </IconButton>
      </Tooltip>
      <Popover open={!!anchor} anchorEl={anchor} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { width: 380, maxWidth: '94vw', mt: 1 } } }}>
        <Box sx={{ p: 2, pb: 1 }}><Typography variant="subtitle1" fontWeight={700}>Needs your attention</Typography></Box>
        <Divider />
        {alerts.length === 0 && <Typography variant="body2" color="text.secondary" sx={{ p: 3, textAlign: 'center' }}>You are all caught up.</Typography>}
        <List dense sx={{ p: 1, maxHeight: 440, overflow: 'auto' }}>
          {alerts.map((a) => <Row key={a.id} a={a} onGo={(l) => { setAnchor(null); navigate(l); }} />)}
        </List>
      </Popover>
    </>
  );
}

/** The same list, as a card at the top of the dashboard. Hidden when there is nothing to do. */
export function AlertsPanel() {
  const { alerts } = useAlerts();
  const navigate = useNavigate();
  if (alerts.length === 0) return null;
  return (
    <Card sx={{ borderLeft: '4px solid', borderLeftColor: alerts.some((a) => a.severity === 'error') ? 'error.main' : 'warning.main' }}>
      <CardContent sx={{ pb: '8px !important' }}>
        <Typography variant="h6" sx={{ mb: 0.5 }}>Needs attention</Typography>
        <Box sx={{ display: 'grid', gap: 0.5, gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' } }}>
          {alerts.map((a) => <Row key={a.id} a={a} onGo={navigate} />)}
        </Box>
      </CardContent>
    </Card>
  );
}

/** Pops up once after sign-in when something urgent is waiting. "Later" keeps it quiet until the next sign-in. */
export function AlertsPopup() {
  const { alerts, loaded } = useAlerts();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(false);
  const urgent = alerts.filter((a) => a.severity === 'error');

  useEffect(() => {
    if (!loaded || shown) return;
    setShown(true);
    let seen = false;
    try { seen = sessionStorage.getItem(SEEN_KEY) === '1'; } catch { /* storage blocked: show it */ }
    if (!seen && urgent.length > 0) setOpen(true);
  }, [loaded, shown, urgent.length]);

  const close = () => {
    setOpen(false);
    try { sessionStorage.setItem(SEEN_KEY, '1'); } catch { /* ignore */ }
  };

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="sm">
      <DialogTitle sx={{ color: 'error.main' }}>Needs your attention</DialogTitle>
      <DialogContent sx={{ pb: 0 }}>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>These are overdue or past their limit:</Typography>
        <List dense disablePadding>
          {urgent.map((a) => <Row key={a.id} a={a} onGo={(l) => { close(); navigate(l); }} />)}
        </List>
        {alerts.length > urgent.length && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
            {alerts.length - urgent.length} more item{alerts.length - urgent.length > 1 ? 's' : ''} in the alerts bell.
          </Typography>
        )}
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button onClick={close}>Remind me later</Button>
        <Button variant="contained" onClick={() => { close(); navigate(urgent[0]?.link ?? '/'); }}>Open the first one</Button>
      </DialogActions>
    </Dialog>
  );
}
