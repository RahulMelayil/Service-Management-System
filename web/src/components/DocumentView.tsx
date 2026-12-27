import { useState, type ReactNode } from 'react';
import dayjs from 'dayjs';
import { QRCodeSVG } from 'qrcode.react';
import { Box, Typography } from '@mui/material';
import { fmtMoney } from '../utils/format';
import { rupeesInWords } from '../utils/words';

export interface DocCompany {
  name: string;
  gstin: string;
  address: string;
  phone: string;
  email?: string;
  stateCode: string;
  bank?: { name: string; account: string; ifsc: string; holder: string };
  upiId?: string;
  terms?: string;
  titles?: { invoice: string; jobCard: string };
}

export interface DocData {
  title: string; // "Job Card" or "Estimate"
  docWord?: string; // what the details panel calls it: "Job Card" (default)
  noLabel: string; // "Invoice No." / "Job Card No." / "Estimate No."
  section?: string | null; // the customer's section / department
  number: string;
  date: string;
  extraDetails?: { label: string; value: string }[]; // due date, valid until, request no.
  placeOfSupply: string | null;
  isInterState: boolean;
  company: DocCompany;
  customer: { name: string; address: string | null; city: string | null; mobile: string; gstin: string | null; stateCode?: string | null };
  branch?: { name: string; address: string | null; city: string | null; contactMobile: string | null; gstin: string | null; stateCode: string | null } | null;
  items: { id: string; description: string; hsnSac: string | null; qty: string; unit?: string; unitPrice: string; gstRate: string; taxable: string; taxAmount: string; total: string }[];
  subtotal: string;
  roundOff: string;
  total: string;
  paid?: { amount: string; balance: number }; // invoices only
  stamp?: { text: string; tone: 'success' | 'error' | 'warning' }; // PAID, CANCELLED, OVERDUE ... drawn across the items
  copyLabel?: string; // e.g. "Original for recipient"
}

const PURPLE = '#5b50d6'; // header bands and table heads
const DEEP = '#3f35a8'; // titles and the grand total
const TINT = '#f3f2ff'; // header block and total rows
const ZEBRA = '#faf9ff';
const STAMP = { success: '#2e7d32', error: '#c62828', warning: '#d97706' } as const;
const line = '1px solid #b9bccb';
const num = (v: string | number) => Number(v);
const rupees = (v: string | number) => fmtMoney(v);

function Band({ children, align = 'left', sx }: { children: ReactNode; align?: 'left' | 'right' | 'center'; sx?: object }) {
  return <Box sx={{ bgcolor: PURPLE, color: '#fff', fontWeight: 700, fontSize: 12.5, letterSpacing: '0.03em', px: 1.25, py: 0.6, textAlign: align, ...sx }}>{children}</Box>;
}

/** Hides an image that is not there, so the layout works before the logo / QR files are added. */
function OptionalImage({ src, alt, height }: { src: string; alt: string; height: number }) {
  const [ok, setOk] = useState(true);
  if (!ok) return null;
  return <img src={src} alt={alt} height={height} style={{ display: 'block' }} onError={() => setOk(false)} />;
}

/** One printable layout for job cards and estimates. No tax or GST detail is shown: the tax invoice is raised elsewhere. */
export function DocumentView({ doc }: { doc: DocData }) {
  const { company: co, customer: c, branch: b } = doc;

  const rows = doc.items.map((i) => ({ ...i }));
  const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + f(r), 0);

  const itemsTotal = sum((r) => num(r.taxable)); // line values, no tax
  const roundOff = num(doc.roundOff);
  const billAddress = [b?.address ?? c.address, b?.city ?? c.city].filter(Boolean).join(', ');
  const bankLines = co.bank && (co.bank.account || co.bank.name);
  const cell = { borderLeft: line, p: '4px 6px', fontSize: 12.5 } as const;

  return (
    <Box sx={{ maxWidth: 900, mx: 'auto', width: '100%', bgcolor: '#fff', color: '#111', fontSize: 13 }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 2, mb: 1.25, pb: 0.75, borderBottom: `3px solid ${PURPLE}` }}>
        <Typography sx={{ fontSize: 26, fontWeight: 800, letterSpacing: '0.12em', color: DEEP, lineHeight: 1 }}>{doc.title.toUpperCase()}</Typography>
        {doc.copyLabel && (
          <Typography sx={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.1em', color: PURPLE, border: `1.5px solid ${PURPLE}`, borderRadius: 1, px: 1, py: 0.25 }}>
            {doc.copyLabel.toUpperCase()}
          </Typography>
        )}
      </Box>
      <Box sx={{ border: line, borderTop: `4px solid ${PURPLE}`, position: 'relative', overflow: 'hidden', borderRadius: '2px' }}>
        {/* company */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, p: 1.75, minHeight: 120, bgcolor: TINT }}>
          <Box><OptionalImage src={`${import.meta.env.BASE_URL}logo.png`} alt="" height={70} /></Box>
          <Box sx={{ textAlign: 'right' }}>
            <Typography sx={{ fontSize: 25, fontWeight: 800, lineHeight: 1.2, color: DEEP }}>{co.name}</Typography>
            <Typography sx={{ fontSize: 12.5 }}>{co.address}</Typography>
            <Typography sx={{ fontSize: 12.5 }}>Phone no.: {co.phone}{co.email ? ` Email: ${co.email}` : ''}</Typography>
          </Box>
        </Box>

        {/* customer / details */}
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', borderTop: line }}>
          <Band>{doc.title === 'Estimate' ? 'Estimate For' : 'Customer'}</Band>
          <Band align="right">{doc.title === 'Estimate' ? 'Estimate Details' : `${doc.docWord ?? 'Job Card'} Details`}</Band>
          <Box sx={{ p: 1, borderTop: 0, display: 'grid', gap: 0.7, fontSize: 12.5 }}>
            <b>{c.name}{b ? ` – ${b.name}` : ''}</b>
            {billAddress && <span>{billAddress}</span>}
            <span>Contact No. : {b?.contactMobile ?? c.mobile}</span>
            {doc.section && <span>Section / Department : <b>{doc.section}</b></span>}
          </Box>
          <Box sx={{ p: 1, borderLeft: line, textAlign: 'right', display: 'grid', gap: 0.7, alignContent: 'start', fontSize: 12.5 }}>
            <span>{doc.noLabel} : <b style={{ color: DEEP, fontSize: 14 }}>{doc.number}</b></span>
            <span>Date : {dayjs(doc.date).format('DD-MM-YYYY')}</span>
            {doc.extraDetails?.map((d) => <span key={d.label}>{d.label} : {d.value}</span>)}
          </Box>
        </Box>

        {/* items */}
        <Box sx={{ overflowX: 'auto', borderTop: line }}>
          <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', minWidth: 520 }}>
            <thead>
              <tr>
                {['#', 'Item / Service', 'Quantity', 'Unit', 'Price/ Unit', 'Amount'].map((h, i) => (
                  <Box component="th" key={h} sx={{ bgcolor: PURPLE, color: '#fff', p: '4px 6px', fontSize: 12.5, textAlign: i < 2 ? 'left' : i === 3 ? 'center' : 'right', borderLeft: i ? '1px solid #fff' : 0 }}>{h}</Box>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, n) => (
                <tr key={r.id} style={{ borderBottom: line, background: n % 2 ? ZEBRA : '#fff' }}>
                  <Box component="td" sx={{ p: '6px', fontSize: 12.5 }}>{n + 1}</Box>
                  <Box component="td" sx={{ ...cell, fontWeight: 700 }}>{r.description}</Box>
                  <Box component="td" sx={{ ...cell, textAlign: 'right' }}>{num(r.qty)}</Box>
                  <Box component="td" sx={{ ...cell, textAlign: 'center' }}>{r.unit ?? 'Nos'}</Box>
                  <Box component="td" sx={{ ...cell, textAlign: 'right', whiteSpace: 'nowrap' }}>{rupees(r.unitPrice)}</Box>
                  <Box component="td" sx={{ ...cell, textAlign: 'right', whiteSpace: 'nowrap' }}>{rupees(r.taxable)}</Box>
                </tr>
              ))}
              <tr style={{ fontWeight: 700, background: TINT }}>
                <td />
                <Box component="td" sx={cell}>Total</Box>
                <Box component="td" sx={{ ...cell, textAlign: 'right' }}>{sum((r) => num(r.qty))}</Box>
                <Box component="td" sx={cell} />
                <Box component="td" sx={cell} />
                <Box component="td" sx={{ ...cell, textAlign: 'right' }}>{rupees(itemsTotal)}</Box>
              </tr>
            </tbody>
          </Box>
        </Box>

        {/* amount in words + amounts */}
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', borderTop: line }}>
          <Box>
            <Band align="center">Amount In Words</Band>
            <Box sx={{ p: 1, textAlign: 'center', fontSize: 12.5, fontStyle: 'italic', fontWeight: 600 }}>{rupeesInWords(num(doc.total))}</Box>
          </Box>
          <Box sx={{ borderLeft: line }}>
            <Band>Amounts</Band>
            {[
              ['Sub Total', rupees(itemsTotal), false],
              ...(roundOff ? [['Round off', `${roundOff < 0 ? '- ' : '+ '}${rupees(Math.abs(roundOff))}`, false] as const] : []),
              ['Total', rupees(doc.total), true],
              ...(doc.paid ? [['Paid', rupees(doc.paid.amount), false] as const, ['Balance due', rupees(doc.paid.balance), true] as const] : []),
            ].map(([k, v, bold]) => (
              <Box key={k as string} sx={{
                display: 'flex', justifyContent: 'space-between', p: '5px 10px', fontSize: bold ? 14.5 : 12.5, fontWeight: bold ? 800 : 400,
                borderBottom: line, bgcolor: bold ? TINT : undefined, color: bold ? DEEP : undefined,
              }}>
                <span>{k}</span><span>{v}</span>
              </Box>
            ))}
          </Box>
        </Box>


        {/* bank / terms / signatory */}
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', borderTop: line, '@media (max-width:700px)': { gridTemplateColumns: '1fr' } }}>
          <Box>
            <Band>Bank Details</Band>
            <Box sx={{ display: 'flex', gap: 1.5, p: 1, fontSize: 12.5 }}>
              <Box sx={{ flexShrink: 0 }}>
                {co.upiId
                  ? <QRCodeSVG value={`upi://pay?pa=${encodeURIComponent(co.upiId)}&pn=${encodeURIComponent(co.name)}&cu=INR`} size={84} />
                  : <OptionalImage src="/upi-qr.png" alt="UPI QR" height={84} />}
                {(co.upiId) && <Typography sx={{ fontSize: 10, mt: 0.5 }}>Scan to pay</Typography>}
              </Box>
              {bankLines && (
                <Box sx={{ display: 'grid', gap: 0.6 }}>
                  <span>Name : {co.bank!.name}</span>
                  <span>Account No. : {co.bank!.account}</span>
                  <span>IFSC code : {co.bank!.ifsc}</span>
                  <span>Account holder's name : {co.bank!.holder}</span>
                </Box>
              )}
            </Box>
          </Box>
          <Box sx={{ borderLeft: line }}>
            <Band>Terms and Conditions</Band>
            <Box sx={{ p: 1, fontSize: 12.5, whiteSpace: 'pre-line' }}>{co.terms}</Box>
          </Box>
          <Box sx={{ borderLeft: line, p: 1.5, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: 150, fontSize: 12.5, textAlign: 'center' }}>
            <span>For : {co.name}</span>
            <b style={{ borderTop: '1px solid #888', paddingTop: 4 }}>Authorized Signatory</b>
          </Box>
        </Box>

        {doc.stamp && (
          <Box sx={{
            position: 'absolute', top: 285, right: 36, transform: 'rotate(-14deg)', pointerEvents: 'none',
            border: `4px solid ${STAMP[doc.stamp.tone]}`, color: STAMP[doc.stamp.tone], borderRadius: 2, px: 2.5, py: 0.5,
            fontSize: 34, fontWeight: 900, letterSpacing: '0.14em', opacity: 0.38, textTransform: 'uppercase',
          }}>
            {doc.stamp.text}
          </Box>
        )}
      </Box>
      <Typography align="center" sx={{ mt: 1, fontSize: 10.5, color: '#7a7f93' }}>This is a computer-generated document.</Typography>
    </Box>
  );
}
