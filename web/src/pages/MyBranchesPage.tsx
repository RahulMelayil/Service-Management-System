import { Box, Typography } from '@mui/material';
import { BranchesCard } from '../components/BranchesCard';

export default function MyBranchesPage() {
  return (
    <Box sx={{ display: 'grid', gap: 2, maxWidth: 1000 }}>
      <Typography variant="h5" fontWeight={600}>My branches</Typography>
      <Typography color="text.secondary">
        If your organisation has several locations, add them here. When you raise a service request you choose which branch it is for.
      </Typography>
      <BranchesCard mine />
    </Box>
  );
}
