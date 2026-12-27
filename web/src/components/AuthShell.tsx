import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import {
  Box, IconButton, InputAdornment, Link, TextField, ThemeProvider, Tab, Tabs, Typography, createTheme, type TextFieldProps,
} from '@mui/material';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import SupportAgentOutlinedIcon from '@mui/icons-material/SupportAgentOutlined';
import MemoryOutlinedIcon from '@mui/icons-material/MemoryOutlined';
import HandshakeOutlinedIcon from '@mui/icons-material/HandshakeOutlined';

export const BRAND = { blue: '#0093CB', navy: '#102A43', light: '#EAF7FC', grey: '#F3F7FA', text: '#1E293B' };

const authTheme = createTheme({
  palette: { primary: { main: BRAND.blue, contrastText: '#fff' }, text: { primary: BRAND.text } },
  shape: { borderRadius: 10 },
  typography: { fontFamily: 'Inter, "Segoe UI", Roboto, sans-serif' },
  components: {
    MuiButton: { styleOverrides: { root: { textTransform: 'none', fontWeight: 600, boxShadow: 'none', transition: 'all .2s' } } },
  },
});

/** Where the support link goes; set VITE_SUPPORT_URL (for example a mailto: or a web page) and the link appears. */
const SUPPORT_URL: string | undefined = import.meta.env.VITE_SUPPORT_URL;

const HIGHLIGHTS = [
  { icon: <SupportAgentOutlinedIcon />, text: 'Reliable IT Support' },
  { icon: <MemoryOutlinedIcon />, text: 'Smart Technology Solutions' },
  { icon: <HandshakeOutlinedIcon />, text: 'Customer-Focused Service' },
];

/** The company logo, exactly as supplied in web/public/logo.png. Until that file is there the app name is shown as plain text. */
function Logo() {
  const [missing, setMissing] = useState(false);
  if (missing) {
    return <Typography sx={{ fontSize: 24, fontWeight: 800, letterSpacing: -0.3, color: BRAND.navy }}>ServiceDesk Pro</Typography>;
  }
  return (
    <Box component="img" src={`${import.meta.env.BASE_URL}logo.png`} alt="Company logo" onError={() => setMissing(true)}
      sx={{ height: { xs: 40, md: 60 }, maxWidth: 260, objectFit: 'contain', objectPosition: 'left', display: 'block' }} />
  );
}

/** Faint network / circuit lines behind the branding panel. */
function CircuitPattern() {
  const nodes = [[90, 80], [120, 110], [230, 110], [260, 80], [100, 240], [180, 240], [220, 200], [160, 290], [250, 290], [300, 200], [60, 200], [120, 20]];
  return (
    <Box component="svg" aria-hidden viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice"
      sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.16, pointerEvents: 'none' }}>
      <g fill="none" stroke="#7fd4f2" strokeWidth="1">
        <path d="M0 80h90l30 30h110l30-30h140" /><path d="M0 200h60l40 40h80l40-40h180" /><path d="M0 320h130l30-30h90l30 30h120" />
        <path d="M120 0v110M230 110v90M180 240v80M300 0v200M60 200v200" />
      </g>
      <g fill="#7fd4f2">
        {nodes.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="3.5" />)}
      </g>
    </Box>
  );
}

/** The two doors into the system, as a segmented switch. */
export function PortalTabs({ current }: { current: 'customer' | 'staff' }) {
  const navigate = useNavigate();
  return (
    <Tabs value={current} onChange={(_, v) => navigate(v === 'customer' ? '/customer' : '/login')} variant="fullWidth"
      slotProps={{ indicator: { sx: { display: 'none' } } }}
      sx={{ bgcolor: BRAND.grey, borderRadius: 3, p: 0.5, minHeight: 0, '& .MuiTabs-list': { gap: 0.5 } }}>
      {(['customer', 'staff'] as const).map((v) => (
        <Tab key={v} value={v} disableRipple label={v === 'customer' ? 'Customer Portal' : 'Staff Portal'}
          sx={{
            textTransform: 'none', fontWeight: 600, minHeight: 40, borderRadius: 2.5, color: BRAND.text, transition: 'all .25s',
            '&.Mui-selected': { bgcolor: BRAND.blue, color: '#fff', boxShadow: '0 4px 12px rgba(0,147,203,.35)' },
          }} />
      ))}
    </Tabs>
  );
}

/** A password box with a show / hide eye. */
export function PasswordField(props: TextFieldProps) {
  const [show, setShow] = useState(false);
  return (
    <TextField {...props} type={show ? 'text' : 'password'}
      slotProps={{
        ...props.slotProps,
        input: {
          endAdornment: (
            <InputAdornment position="end">
              <IconButton edge="end" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow((s) => !s)} onMouseDown={(e) => e.preventDefault()}>
                {show ? <VisibilityOffOutlinedIcon fontSize="small" /> : <VisibilityOutlinedIcon fontSize="small" />}
              </IconButton>
            </InputAdornment>
          ),
        },
      }} />
  );
}

/** The split-screen frame shared by the customer and staff sign-in screens. */
export function AuthShell({ current, title, subtitle, description, children, secureNote }: {
  current: 'customer' | 'staff'; title: string; subtitle: string; description?: string; children: ReactNode; secureNote?: string;
}) {
  return (
    <ThemeProvider theme={authTheme}>
      <Box sx={{ minHeight: '100vh', display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1.05fr 1fr' }, gridTemplateRows: { xs: 'auto 1fr', md: '1fr' }, bgcolor: BRAND.grey, color: BRAND.text }}>
        {/* branding */}
        <Box sx={{
          position: 'relative', overflow: 'hidden', color: '#fff', p: { xs: 3, md: 7 }, display: 'flex', flexDirection: 'column', justifyContent: 'center',
          background: `linear-gradient(145deg, ${BRAND.navy} 0%, #0b4a6e 55%, ${BRAND.blue} 130%)`,
        }}>
          <CircuitPattern />
          <Box sx={{ position: 'relative', display: 'grid', gap: { xs: 1.5, md: 4 } }}>
            <Box sx={{ bgcolor: '#fff', borderRadius: 3, px: 2, py: 1.25, width: 'fit-content', boxShadow: '0 8px 24px rgba(0,0,0,.2)' }}><Logo /></Box>
            <Box>
              <Typography component="h1" sx={{ fontSize: { xs: 22, md: 42 }, fontWeight: 800, lineHeight: 1.15, letterSpacing: -0.5, maxWidth: 520 }}>
                Technology That Works. Support That Cares.
              </Typography>
              <Typography sx={{ mt: { xs: 0.5, md: 2 }, fontSize: { xs: 14, md: 17 }, color: 'rgba(255,255,255,.82)', maxWidth: 480 }}>
                Your trusted partner for IT solutions, technical support, and reliable service.
              </Typography>
            </Box>
            <Box sx={{ display: { xs: 'none', md: 'grid' }, gap: 1.5, mt: 1 }}>
              {HIGHLIGHTS.map((h) => (
                <Box key={h.text} sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                  <Box sx={{ width: 40, height: 40, borderRadius: 2.5, display: 'grid', placeItems: 'center', bgcolor: 'rgba(255,255,255,.12)', color: '#7fd4f2' }}>{h.icon}</Box>
                  <Typography fontWeight={600}>{h.text}</Typography>
                </Box>
              ))}
            </Box>
          </Box>
        </Box>

        {/* sign-in */}
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', p: { xs: 2, md: 5 }, gap: 3 }}>
          <Box sx={{ width: '100%', maxWidth: 460, bgcolor: '#fff', borderRadius: 4, p: { xs: 3, sm: 4.5 }, boxShadow: '0 20px 50px rgba(16,42,67,.12)', display: 'grid', gap: 2.5 }}>
            <PortalTabs current={current} />
            <Box key={current} sx={{ animation: 'authFade .3s ease', '@keyframes authFade': { from: { opacity: 0, transform: 'translateY(6px)' }, to: { opacity: 1, transform: 'none' } } }}>
              <Typography component="h2" sx={{ fontSize: 26, fontWeight: 800, color: BRAND.navy, letterSpacing: -0.3 }}>{title}</Typography>
              <Typography sx={{ color: BRAND.blue, fontWeight: 600, mt: 0.25 }}>{subtitle}</Typography>
              {description && <Typography variant="body2" sx={{ mt: 1, color: 'rgba(30,41,59,.75)' }}>{description}</Typography>}
            </Box>
            {children}
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.75, color: 'rgba(30,41,59,.65)', bgcolor: BRAND.light, borderRadius: 2, py: 1 }}>
              <LockOutlinedIcon sx={{ fontSize: 16, color: BRAND.blue }} />
              <Typography variant="caption" fontWeight={600}>{secureNote ?? 'Secure, encrypted sign-in'}</Typography>
            </Box>
          </Box>
          <Box sx={{ textAlign: 'center', display: 'grid', gap: 0.5 }}>
            <Typography variant="body2" sx={{ color: BRAND.navy, fontWeight: 600 }}>Reliable Support. Smart Solutions. Better Experience.</Typography>
            <Typography variant="caption" color="text.secondary">
              © 2026 All Rights Reserved.
              {SUPPORT_URL && <> · <Link href={SUPPORT_URL} underline="hover">Contact support</Link></>}
            </Typography>
          </Box>
        </Box>
      </Box>
    </ThemeProvider>
  );
}
