import React, { useState, useEffect } from 'react';
import {
  Container,
  CssBaseline,
  ThemeProvider,
  createTheme,
  AppBar,
  Toolbar,
  Typography,
  Tabs,
  Tab,
  Box,
  Card,
  CardContent,
  Chip,
  IconButton,
  Button,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Badge,
  Grid,
  Pagination,
  Snackbar,
  Alert,
  Divider,
  Paper,
  Tooltip
} from '@mui/material';
import {
  Notifications as NotificationsIcon,
  Star as StarIcon,
  Settings as SettingsIcon,
  Drafts as DraftsIcon,
  Delete as DeleteIcon,
  CheckCircle as CheckCircleIcon,
  Info as InfoIcon,
  Warning as WarningIcon,
  Announcement as AnnouncementIcon
} from '@mui/icons-material';

// 1. Create a Premium Dark/Light Theme with Harmonious Colors
const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: {
      main: '#3f51b5', // Royal Blue
    },
    secondary: {
      main: '#00e676', // Bright Emerald Green
    },
    background: {
      default: '#0a192f', // Deep dark navy
      paper: '#112240',
    },
    text: {
      primary: '#e6f1ff',
      secondary: '#8892b0',
    },
  },
  typography: {
    fontFamily: '"Outfit", "Inter", "Roboto", sans-serif',
    h5: {
      fontWeight: 700,
      letterSpacing: '0.5px',
    },
    button: {
      textTransform: 'none',
      fontWeight: 600,
    },
  },
});

const API_BASE_URL = 'http://4.224.186.213/evaluation-service/notifications';

function App() {
  const [activeTab, setActiveTab] = useState(0);
  const [token, setToken] = useState(localStorage.getItem('notification_token') || '');
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  // Filtering & Pagination State
  const [typeFilter, setTypeFilter] = useState('All');
  const [limit, setLimit] = useState(10);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  
  // Priority Tab Limit
  const [priorityLimit, setPriorityLimit] = useState(10);
  
  // Viewed Notification IDs Tracker
  const [viewedIds, setViewedIds] = useState(() => {
    const saved = localStorage.getItem('viewed_notification_ids');
    return saved ? JSON.parse(saved) : [];
  });

  // Real-time Push Simulation State
  const [snackbarMessage, setSnackbarMessage] = useState(null);
  const [realtimeNotifications, setRealtimeNotifications] = useState([]);

  // Save viewed IDs to localStorage
  useEffect(() => {
    localStorage.setItem('viewed_notification_ids', JSON.stringify(viewedIds));
  }, [viewedIds]);

  // Save token to localStorage
  const handleSaveToken = (newToken) => {
    setToken(newToken);
    localStorage.setItem('notification_token', newToken);
    setError('');
    setPage(1);
    fetchData(newToken);
  };

  // Fetch from Live API
  const fetchData = async (currentToken = token) => {
    if (!currentToken) {
      setError('Please configure your Bearer token in settings.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE_URL}?limit=100&page=1`, {
        headers: {
          'Authorization': `Bearer ${currentToken}`,
          'Accept': 'application/json'
        }
      });
      if (response.status === 401) {
        setError('401 Unauthorized: Invalid authorization token.');
        setNotifications([]);
        setLoading(false);
        return;
      }
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const data = await response.json();
      setNotifications(data.notifications || []);
    } catch (err) {
      setError(`Failed to fetch notifications: ${err.message}`);
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  };

  // Initial fetch and polling
  useEffect(() => {
    if (token) {
      fetchData();
    }
  }, []);

  // 15-second real-time notification push simulation
  useEffect(() => {
    const mockEvents = [
      {
        ID: `mock-${Date.now()}-1`,
        Type: 'Placement',
        Message: 'Google India is opening software engineer roles.',
        Timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19)
      },
      {
        ID: `mock-${Date.now()}-2`,
        Type: 'Result',
        Message: 'End semester exam schedules released.',
        Timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19)
      },
      {
        ID: `mock-${Date.now()}-3`,
        Type: 'Event',
        Message: 'Sports Fest registrations start tomorrow.',
        Timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19)
      }
    ];

    const interval = setInterval(() => {
      if (!token) return;
      // Randomly pick one mock event
      const randomEvent = mockEvents[Math.floor(Math.random() * mockEvents.length)];
      setRealtimeNotifications(prev => [randomEvent, ...prev]);
      setSnackbarMessage(`New ${randomEvent.Type} Notification: ${randomEvent.Message}`);
    }, 15000);

    return () => clearInterval(interval);
  }, [token]);

  // Combine live notifications and simulated real-time notifications
  const allNotifications = [...realtimeNotifications, ...notifications];

  // Helper to mark single notification as read
  const markAsRead = (id) => {
    if (!viewedIds.includes(id)) {
      setViewedIds(prev => [...prev, id]);
    }
  };

  // Mark all as read helper
  const markAllAsRead = () => {
    const unreadIds = allNotifications.map(n => n.ID).filter(id => !viewedIds.includes(id));
    setViewedIds(prev => [...prev, ...unreadIds]);
  };

  // Reset/Clear notifications
  const clearAllMockNotifications = () => {
    setRealtimeNotifications([]);
    setViewedIds([]);
  };

  // Helper to compute priority weights
  const getWeight = (type) => {
    switch (type?.toLowerCase()) {
      case 'placement': return 3;
      case 'result': return 2;
      case 'event': return 1;
      default: return 0;
    }
  };

  const getPriorityColor = (type) => {
    switch (type?.toLowerCase()) {
      case 'placement': return 'error'; // Red
      case 'result': return 'warning'; // Orange
      case 'event': return 'info'; // Blue
      default: return 'default';
    }
  };

  const getPriorityIcon = (type) => {
    switch (type?.toLowerCase()) {
      case 'placement': return <AnnouncementIcon />;
      case 'result': return <WarningIcon />;
      case 'event': return <InfoIcon />;
      default: return <NotificationsIcon />;
    }
  };

  // Filter and Paginate 'All Notifications'
  const filteredNotifications = allNotifications.filter(n => {
    if (typeFilter === 'All') return true;
    return n.Type?.toLowerCase() === typeFilter.toLowerCase();
  });

  const startIndex = (page - 1) * limit;
  const paginatedNotifications = filteredNotifications.slice(startIndex, startIndex + limit);
  const totalCount = filteredNotifications.length;
  const computedTotalPages = Math.ceil(totalCount / limit) || 1;

  // Compile Priority Inbox List
  // Determined by combination of Weight (Placement > Result > Event) and Recency
  const sortedPriorityInbox = [...allNotifications]
    .filter(n => !viewedIds.includes(n.ID)) // Priority Inbox typically focuses on Unread
    .sort((a, b) => {
      const weightA = getWeight(a.Type);
      const weightB = getWeight(b.Type);
      if (weightA !== weightB) {
        return weightB - weightA;
      }
      return new Date(b.Timestamp.replace(' ', 'T')).getTime() - new Date(a.Timestamp.replace(' ', 'T')).getTime();
    });

  const displayPriorityInbox = sortedPriorityInbox.slice(0, priorityLimit);

  // Unread badge count
  const unreadCount = allNotifications.filter(n => !viewedIds.includes(n.ID)).length;

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <AppBar position="static" color="primary" elevation={4}>
        <Toolbar>
          <NotificationsIcon sx={{ mr: 2 }} />
          <Typography variant="h5" sx={{ flexGrow: 1, fontWeight: 'bold' }}>
            AFFORDMED Notification Hub
          </Typography>
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <Badge badgeContent={unreadCount} color="error" sx={{ mr: 2 }}>
              <NotificationsIcon />
            </Badge>
            <Typography variant="body2" color="inherit">
              {token ? 'Status: Connected' : 'Status: Offline'}
            </Typography>
          </Box>
        </Toolbar>
      </AppBar>

      <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
        <Grid container spacing={4}>
          {/* Main Controls & Navigation */}
          <Grid item xs={12} md={4}>
            <Paper elevation={3} sx={{ p: 3, mb: 3 }}>
              <Typography variant="h6" gutterBottom>
                Settings & Auth
              </Typography>
              <Divider sx={{ mb: 2 }} />
              <TextField
                label="Bearer Token"
                variant="outlined"
                fullWidth
                size="small"
                type="password"
                value={token}
                onChange={(e) => handleSaveToken(e.target.value)}
                placeholder="Paste JWT token here..."
                sx={{ mb: 2 }}
              />
              <Button
                variant="contained"
                color="secondary"
                fullWidth
                onClick={() => fetchData()}
                disabled={loading}
                sx={{ mb: 2 }}
              >
                {loading ? 'Fetching...' : 'Force Sync API'}
              </Button>
              {error && (
                <Alert severity="error" sx={{ mt: 1 }}>
                  {error}
                </Alert>
              )}
            </Paper>

            <Paper elevation={3} sx={{ p: 3 }}>
              <Typography variant="h6" gutterBottom>
                Local Management
              </Typography>
              <Divider sx={{ mb: 2 }} />
              <Button
                variant="outlined"
                color="primary"
                fullWidth
                onClick={markAllAsRead}
                startIcon={<CheckCircleIcon />}
                sx={{ mb: 2 }}
              >
                Mark All as Read
              </Button>
              <Button
                variant="outlined"
                color="error"
                fullWidth
                onClick={clearAllMockNotifications}
                startIcon={<DeleteIcon />}
              >
                Reset Local State
              </Button>
              <Box sx={{ mt: 3, p: 2, bgcolor: 'background.default', borderRadius: 1 }}>
                <Typography variant="body2" color="text.secondary">
                  * Live real-time simulation generates mock notifications every 15 seconds to demonstrate instant alerts.
                </Typography>
              </Box>
            </Paper>
          </Grid>

          {/* Notifications Display Section */}
          <Grid item xs={12} md={8}>
            <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}>
              <Tabs value={activeTab} onChange={(e, val) => setActiveTab(val)} color="secondary">
                <Tab icon={<NotificationsIcon />} label="All Notifications" />
                <Tab icon={<StarIcon />} label="Priority Inbox" />
              </Tabs>
            </Box>

            {/* TAB 0: ALL NOTIFICATIONS */}
            {activeTab === 0 && (
              <Box>
                {/* Filters */}
                <Box sx={{ display: 'flex', gap: 2, mb: 3, flexWrap: 'wrap', alignItems: 'center' }}>
                  <FormControl size="small" sx={{ minWidth: 120 }}>
                    <InputLabel>Type</InputLabel>
                    <Select
                      value={typeFilter}
                      label="Type"
                      onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}
                    >
                      <MenuItem value="All">All Types</MenuItem>
                      <MenuItem value="Placement">Placements</MenuItem>
                      <MenuItem value="Result">Results</MenuItem>
                      <MenuItem value="Event">Events</MenuItem>
                    </Select>
                  </FormControl>

                  <FormControl size="small" sx={{ minWidth: 100 }}>
                    <InputLabel>Limit</InputLabel>
                    <Select
                      value={limit}
                      label="Limit"
                      onChange={(e) => { setLimit(e.target.value); setPage(1); }}
                    >
                      <MenuItem value={5}>5 per page</MenuItem>
                      <MenuItem value={10}>10 per page</MenuItem>
                      <MenuItem value={20}>20 per page</MenuItem>
                      <MenuItem value={50}>50 per page</MenuItem>
                    </Select>
                  </FormControl>
                </Box>

                {/* Notifications List */}
                {paginatedNotifications.length === 0 ? (
                  <Paper sx={{ p: 4, textAlign: 'center' }}>
                    <Typography color="text.secondary">No notifications found.</Typography>
                  </Paper>
                ) : (
                  paginatedNotifications.map((notif) => {
                    const isRead = viewedIds.includes(notif.ID);
                    return (
                      <Card
                        key={notif.ID}
                        onClick={() => markAsRead(notif.ID)}
                        sx={{
                          mb: 2,
                          cursor: 'pointer',
                          position: 'relative',
                          borderLeft: `5px solid ${isRead ? 'transparent' : '#00e676'}`,
                          bgcolor: isRead ? 'background.paper' : '#172a45',
                          transition: '0.2s',
                          '&:hover': {
                            transform: 'translateY(-2px)',
                            boxShadow: 3
                          }
                        }}
                      >
                        <CardContent sx={{ py: 2, '&:last-child': { pb: 2 } }}>
                          <Grid container alignItems="center" spacing={2}>
                            <Grid item>
                              {getPriorityIcon(notif.Type)}
                            </Grid>
                            <Grid item xs>
                              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 0.5 }}>
                                <Chip
                                  label={notif.Type}
                                  size="small"
                                  color={getPriorityColor(notif.Type)}
                                />
                                {!isRead && (
                                  <Chip
                                    label="NEW"
                                    size="small"
                                    color="success"
                                    variant="outlined"
                                  />
                                )}
                                <Typography variant="caption" color="text.secondary" sx={{ ml: 'auto' }}>
                                  {notif.Timestamp}
                                </Typography>
                              </Box>
                              <Typography variant="body1">
                                {notif.Message}
                              </Typography>
                            </Grid>
                          </Grid>
                        </CardContent>
                      </Card>
                    );
                  })
                )}

                {/* Pagination */}
                {computedTotalPages > 1 && (
                  <Box sx={{ display: 'flex', justifyContent: 'center', mt: 3 }}>
                    <Pagination
                      count={computedTotalPages}
                      page={page}
                      onChange={(e, val) => setPage(val)}
                      color="primary"
                    />
                  </Box>
                )}
              </Box>
            )}

            {/* TAB 1: PRIORITY INBOX */}
            {activeTab === 1 && (
              <Box>
                <Box sx={{ display: 'flex', gap: 2, mb: 3, alignItems: 'center' }}>
                  <Typography variant="body1">
                    Displaying top unread notifications ordered by priority weight (Placement &gt; Result &gt; Event) and recency:
                  </Typography>
                  <FormControl size="small" sx={{ minWidth: 100, ml: 'auto' }}>
                    <InputLabel>Display n</InputLabel>
                    <Select
                      value={priorityLimit}
                      label="Display n"
                      onChange={(e) => setPriorityLimit(e.target.value)}
                    >
                      <MenuItem value={10}>Top 10</MenuItem>
                      <MenuItem value={15}>Top 15</MenuItem>
                      <MenuItem value={20}>Top 20</MenuItem>
                    </Select>
                  </FormControl>
                </Box>

                {displayPriorityInbox.length === 0 ? (
                  <Paper sx={{ p: 4, textAlign: 'center' }}>
                    <Typography color="text.secondary">All priority notifications have been viewed!</Typography>
                  </Paper>
                ) : (
                  displayPriorityInbox.map((notif, idx) => (
                    <Card
                      key={notif.ID}
                      onClick={() => markAsRead(notif.ID)}
                      sx={{
                        mb: 2,
                        cursor: 'pointer',
                        borderLeft: '5px solid #ff1744', // Red border for priority focus
                        bgcolor: '#172a45',
                        '&:hover': {
                          transform: 'translateY(-2px)',
                          boxShadow: 3
                        }
                      }}
                    >
                      <CardContent sx={{ py: 2, '&:last-child': { pb: 2 } }}>
                        <Grid container alignItems="center" spacing={2}>
                          <Grid item>
                            <StarIcon sx={{ color: '#ffea00' }} />
                          </Grid>
                          <Grid item xs>
                            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 0.5 }}>
                              <Chip
                                label={notif.Type}
                                size="small"
                                color={getPriorityColor(notif.Type)}
                              />
                              <Chip
                                label={`Priority Rank: ${idx + 1}`}
                                size="small"
                                variant="outlined"
                                color="secondary"
                              />
                              <Typography variant="caption" color="text.secondary" sx={{ ml: 'auto' }}>
                                {notif.Timestamp}
                              </Typography>
                            </Box>
                            <Typography variant="body1">
                              {notif.Message}
                            </Typography>
                          </Grid>
                        </Grid>
                      </CardContent>
                    </Card>
                  ))
                )}
              </Box>
            )}
          </Grid>
        </Grid>
      </Container>

      {/* Real-time Notification Banner alert */}
      <Snackbar
        open={Boolean(snackbarMessage)}
        autoHideDuration={6000}
        onClose={() => setSnackbarMessage(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert
          onClose={() => setSnackbarMessage(null)}
          severity="info"
          variant="filled"
          sx={{ width: '100%' }}
        >
          {snackbarMessage}
        </Alert>
      </Snackbar>
    </ThemeProvider>
  );
}

export default App;
