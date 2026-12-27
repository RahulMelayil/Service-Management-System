import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import dayjs from 'dayjs';
import { Alert, Box, Button, Typography } from '@mui/material';
import { useFetch } from '../hooks/useFetch';
import type { DocCompany } from '../components/DocumentView';
import { stateLabel } from '../utils/states';
import { serviceTypeLabel } from '../utils/requests';

interface Receipt {
  company: DocCompany;
  ticketNo: string;
  createdAt: string;
  receivedAt: string | null;
  itemReceived: boolean;
  serviceType: string;
  priority: string;
  problem: string;
  itemDescription: string | null;
  serialNo: string | null;
  accessories: string | null;
  itemCondition: string | null;
  customer: { name: string; mobile: string; address: string | null; city: string | null };
  customerBranch: { name: string; address: string | null; city: string | null } | null;
  section: { id: string; name: string; inchargeName?: string | null } | null;
  sectionIncharge?: string | null;
  receivedBy: string | null;
}

const PURPLE = '#5b50d6';
const DEEP = '#3f35a8';
const TINT = '#f3f2ff';
const line = '1px solid #b9bccb';

function OptionalImage({ src, height }: { src: string; height: number }) {
  const [ok, setOk] = useState(true);
  if (!ok) return null;
  return <img src={src} alt="" height={height} style={{ display: 'block' }} onError={() => setOk(false)} />;
}

function Field({ k, v }: { k: string; v?: string | null }) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: '170px 1fr', borderBottom: line, fontSize: 13 }}>
      <Box sx={{ bgcolor: TINT, p: '6px 10px', fontWeight: 600, borderRight: line }}>{k}</Box>
      <Box sx={{ p: '6px 10px', whiteSpace: 'pre-wrap' }}>{v || '—'}</Box>
    </Box>
  );
}

/**
 * What the customer is handed when we take an item, or take down a service request, from them.
 * It carries the request number so they can quote it, and gives both sides a signature line.
 */
export default function TicketReceiptPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: r, error } = useFetch<Receipt>(`/tickets/${id}/receipt`);

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!r) return <Typography>Loading…</Typography>;

  const co = r.company;
  const when = r.receivedAt ?? r.createdAt;
  const where = [r.customerBranch?.address ?? r.customer.address, r.customerBranch?.city ?? r.customer.city].filter(Boolean).join(', ');

  return (
    <Box sx={{ display: 'grid', gap: 2, maxWidth: 900 }}>
      <Box className="no-print" sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        <Button variant="contained" onClick={() => window.print()}>Print receipt</Button>
        <Button onClick={() => navigate(`/tickets/${id}`)}>Back to the request</Button>
      </Box>

      <Box sx={{ maxWidth: 900, width: '100%', bgcolor: '#fff', color: '#111' }}>
        <Box sx={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 2, mb: 1.25, pb: 0.75, borderBottom: `3px solid ${PURPLE}` }}>
          <Typography sx={{ fontSize: 24, fontWeight: 800, letterSpacing: '0.1em', color: DEEP, lineHeight: 1 }}>ACKNOWLEDGEMENT RECEIPT</Typography>
          <Typography sx={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.1em', color: PURPLE, border: `1.5px solid ${PURPLE}`, borderRadius: 1, px: 1, py: 0.25 }}>
            {r.itemReceived ? 'ITEM RECEIVED' : 'SERVICE REQUEST LOGGED'}
          </Typography>
        </Box>

        <Box sx={{ border: line, borderTop: `4px solid ${PURPLE}`, borderRadius: '2px', overflow: 'hidden' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, p: 1.75, bgcolor: TINT }}>
            <Box><OptionalImage src={`${import.meta.env.BASE_URL}logo.png`} height={64} /></Box>
            <Box sx={{ textAlign: 'right' }}>
              <Typography sx={{ fontSize: 23, fontWeight: 800, lineHeight: 1.2, color: DEEP }}>{co.name}</Typography>
              <Typography sx={{ fontSize: 12.5 }}>{co.address}</Typography>
              <Typography sx={{ fontSize: 12.5 }}>Phone no.: {co.phone}{co.email ? ` Email: ${co.email}` : ''}</Typography>
            </Box>
          </Box>

          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', borderTop: line }}>
            <Box sx={{ bgcolor: PURPLE, color: '#fff', fontWeight: 700, fontSize: 12.5, px: 1.25, py: 0.6 }}>Receipt details</Box>
            <Box sx={{ bgcolor: PURPLE, color: '#fff', fontWeight: 700, fontSize: 12.5, px: 1.25, py: 0.6, textAlign: 'right' }}>Request no. : {r.ticketNo}</Box>
          </Box>
          <Field k="Date and time" v={dayjs(when).format('DD-MM-YYYY, hh:mm A')} />
          <Field k="Customer" v={`${r.customer.name}${r.customerBranch ? ` – ${r.customerBranch.name}` : ''}`} />
          {r.section && <Field k="Section / department" v={r.section.name} />}
          {r.sectionIncharge && <Field k="Section incharge" v={r.sectionIncharge} />}
          <Field k="Address" v={where} />
          <Field k="Contact no." v={r.customer.mobile} />

          <Box sx={{ bgcolor: PURPLE, color: '#fff', fontWeight: 700, fontSize: 12.5, px: 1.25, py: 0.6 }}>{r.itemReceived ? 'Item received' : 'Service requested'}</Box>
          <Field k="Product / service" v={r.itemDescription} />
          <Field k="Serial no. (S/N)" v={r.serialNo} />
          <Field k="Type" v={serviceTypeLabel(r.serviceType)} />
          {r.itemReceived && <Field k="Accessories received" v={r.accessories ?? 'None'} />}
          {r.itemReceived && <Field k="Condition when received" v={r.itemCondition ?? 'Not noted'} />}
          <Field k="Problem reported" v={r.problem} />

          <Box sx={{ p: 1.25, fontSize: 12, color: '#444' }}>
            {r.itemReceived
              ? 'We acknowledge receipt of the item(s) listed above. Please keep this receipt and quote the request number when you enquire about, or collect, your item.'
              : 'We acknowledge your service request. Please quote the request number when you enquire about its progress.'}
            {co.terms ? ` ${co.terms}` : ''}
          </Box>

          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', borderTop: line, minHeight: 120 }}>
            <Box sx={{ p: 1.5, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', borderRight: line, fontSize: 12.5 }}>
              <span>Customer's signature</span>
              <b style={{ borderTop: '1px solid #888', paddingTop: 4 }}>{r.customer.name}</b>
            </Box>
            <Box sx={{ p: 1.5, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', textAlign: 'right', fontSize: 12.5 }}>
              <span>For : {co.name}</span>
              <b style={{ borderTop: '1px solid #888', paddingTop: 4 }}>Received by{r.receivedBy ? `: ${r.receivedBy}` : ''}</b>
            </Box>
          </Box>
        </Box>
        <Typography align="center" sx={{ mt: 1, fontSize: 10.5, color: '#7a7f93' }}>This is a computer-generated receipt.</Typography>
      </Box>
    </Box>
  );
}
