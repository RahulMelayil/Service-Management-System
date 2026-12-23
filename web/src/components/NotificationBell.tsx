import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Badge, IconButton, ListItemText, Menu, MenuItem, Typography } from '@mui/material';
import NotificationsIcon from '@mui/icons-material/Notifications';
import { api } from '../api/client';
import type { AppNotification } from '../api/types';
import { fmtDateTime } from '../utils/format';

export function NotificationBell() {
  const navigate = useNavigate();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);

  const load = () =>
    api.get<{ items: AppNotification[]; unread: number }>('/notifications').then((r) => {
      setItems(r.data.items);
      setUnread(r.data.unread);
    }).catch(() => undefined);

  useEffect(() => {
    void load();
    const h = setInterval(load, 60_000); // poll every minute
    return () => clearInterval(h);
  }, []);

  const open = async (n: AppNotification) => {
    setAnchor(null);
    if (!n.readAt) await api.post(`/notifications/${n.id}/read`);
    void load();
    if (n.link) navigate(n.link);
  };

  return (
    <>
      <IconButton color="inherit" onClick={(e) => setAnchor(e.currentTarget)}>
        <Badge badgeContent={unread} color="error"><NotificationsIcon /></Badge>
      </IconButton>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)} slotProps={{ paper: { sx: { width: 360, maxHeight: 480 } } }}>
        {items.length === 0 && <MenuItem disabled>No notifications</MenuItem>}
        {items.map((n) => (
          <MenuItem key={n.id} onClick={() => open(n)} sx={{ whiteSpace: 'normal', bgcolor: n.readAt ? undefined : 'action.hover' }}>
            <ListItemText
              primary={n.title}
              secondary={<><Typography variant="body2" component="span">{n.body}</Typography><br />{fmtDateTime(n.createdAt)}</>}
            />
          </MenuItem>
        ))}
        {unread > 0 && (
          <MenuItem onClick={async () => { await api.post('/notifications/read-all'); void load(); }}>
            <Typography color="primary" variant="body2">Mark all as read</Typography>
          </MenuItem>
        )}
      </Menu>
    </>
  );
}
