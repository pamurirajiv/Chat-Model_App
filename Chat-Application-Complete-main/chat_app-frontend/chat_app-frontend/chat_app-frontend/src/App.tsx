import React, { useState, useEffect, useRef } from 'react';
import {
  Box,
  Paper,
  TextField,
  Button,
  List,
  ListItem,
  Typography,
  AppBar,
  Toolbar,
  Chip,
  Card,
  CardContent,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Avatar,
  Badge,
  InputAdornment,
  Tooltip,
} from '@mui/material';
import {
  Send as SendIcon,
  Mic as MicIcon,
  Person as PersonIcon,
  Done as DoneIcon,
  DoneAll as DoneAllIcon,
  Lock as LockIcon,
} from '@mui/icons-material';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import io, { Socket } from 'socket.io-client';

const theme = createTheme({
  palette: {
    primary: { 
      main: '#667eea', 
      light: '#a29bfe', 
      dark: '#5f3dc4' 
    },
    secondary: { 
      main: '#fd79a8', 
      light: '#fdcb6e', 
      dark: '#e84393' 
    },
    background: { 
      default: '#0f0f23', 
      paper: 'rgba(255, 255, 255, 0.05)' 
    },
    text: { 
      primary: '#ffffff', 
      secondary: '#b2b2b2' 
    },
    success: {
      main: '#00b894',
      light: '#55efc4'
    },
    warning: {
      main: '#fdcb6e',
      light: '#fff3cd'
    }
  },
  typography: {
    fontFamily: '"Inter", "SF Pro Display", "Segoe UI", system-ui, sans-serif',
    h6: { fontWeight: 700, letterSpacing: '-0.025em' },
    body1: { fontWeight: 400, letterSpacing: '0.01em' },
    body2: { fontWeight: 400, letterSpacing: '0.01em' }
  },
  shape: { borderRadius: 16 },
  components: {
    MuiCard: { 
      styleOverrides: { 
        root: { 
          boxShadow: '0 8px 32px rgba(102, 126, 234, 0.12)',
          backdropFilter: 'blur(20px)',
          border: '1px solid rgba(255, 255, 255, 0.1)'
        } 
      } 
    },
    MuiButton: { 
      styleOverrides: { 
        root: { 
          borderRadius: 12, 
          textTransform: 'none', 
          fontWeight: 600,
          boxShadow: '0 4px 16px rgba(0, 0, 0, 0.2)'
        } 
      } 
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: 'none',
          backgroundColor: 'rgba(255, 255, 255, 0.05)',
          backdropFilter: 'blur(20px)'
        }
      }
    }
  },
});

interface ChatMessage {
  id: string;
  userId: string;
  username: string;
  message: string;
  timestamp: number;
  type: 'text' | 'voice' | 'system';
  status: 'sent' | 'delivered' | 'read';
  readBy: string[];
}

interface User {
  id: string;
  username: string;
  status: string;
  joinTime: number;
}

const App: React.FC = () => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [onlineUsers, setOnlineUsers] = useState<User[]>([]);
  const [currentMessage, setCurrentMessage] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginOpen, setLoginOpen] = useState(true);
  const [typingUsers, setTypingUsers] = useState<string[]>([]);
  const [isRecording, setIsRecording] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    const newSocket = io('http://localhost:3001');
    setSocket(newSocket);

    newSocket.on('connect', () => {
      console.log('Connected to server');
      setConnected(true);
    });

    newSocket.on('disconnect', () => {
      console.log('Disconnected from server');
      setConnected(false);
      setAuthenticated(false);
    });

    newSocket.on('auth_success', (data: { user: User }) => {
      setAuthenticated(true);
      setLoginOpen(false);
      console.log('Authenticated successfully');
    });

    newSocket.on('auth_error', (data: { message: string }) => {
      alert(data.message);
    });

    newSocket.on('new_message', (message: ChatMessage) => {
      setMessages(prev => [...prev, message]);
      
      // Only auto-mark as delivered/read for messages from other users
      if (newSocket && message.userId !== newSocket.id) {
        // Auto-send delivery confirmation after a short delay
        setTimeout(() => {
          newSocket.emit('message_delivered', { messageId: message.id });
        }, 300);
        
        // Auto-mark as read after user has time to see it (2 seconds)
        setTimeout(() => {
          newSocket.emit('message_read', { messageId: message.id });
        }, 2000);
      }
    });

    newSocket.on('message_history', (history: ChatMessage[]) => {
      setMessages(history);
    });

    newSocket.on('online_users', (users: User[]) => {
      setOnlineUsers(users);
    });

    newSocket.on('message_status_update', (data: { messageId: string; status: string }) => {
      setMessages(prev => prev.map(msg => 
        msg.id === data.messageId 
          ? { ...msg, status: data.status as 'sent' | 'delivered' | 'read' }
          : msg
      ));
    });

    newSocket.on('user_typing', (data: { username: string; typing: boolean }) => {
      if (data.typing) {
        setTypingUsers(prev => 
          prev.includes(data.username) ? prev : [...prev, data.username]
        );
      } else {
        setTypingUsers(prev => prev.filter(user => user !== data.username));
      }
    });

    return () => {
      newSocket.close();
    };
  }, []);

  const handleLogin = () => {
    if (socket && username.trim() && password.trim()) {
      socket.emit('user_join', { username: username.trim(), password });
    }
  };

  const handleSendMessage = () => {
    if (socket && currentMessage.trim()) {
      socket.emit('send_message', { 
        message: currentMessage.trim(),
        type: 'text' 
      });
      setCurrentMessage('');
      
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      socket.emit('typing_stop');
    }
  };

  const handleTyping = () => {
    if (!socket) return;

    socket.emit('typing_start');
    
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('typing_stop');
    }, 2000);
  };

  const handleVoiceMessage = async () => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      alert('Speech recognition not supported in this browser');
      return;
    }

    setIsRecording(true);
    
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      if (socket) {
        socket.emit('voice_message', { transcription: transcript });
      }
      setIsRecording(false);
    };

    recognition.onerror = () => {
      setIsRecording(false);
      alert('Voice recognition error');
    };

    recognition.onend = () => {
      setIsRecording(false);
    };

    recognition.start();
  };

  const formatTime = (timestamp: number) => {
    return new Date(timestamp).toLocaleTimeString([], { 
      hour: '2-digit', 
      minute: '2-digit' 
    });
  };

  const formatMessageContent = (message: ChatMessage) => {
    if (message.type === 'voice') {
      return (
        <Box className="voice-message" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <MicIcon fontSize="small" sx={{ color: '#fdcb6e' }} />
          <span>{message.message}</span>
        </Box>
      );
    }
    return message.message;
  };

  // Status icon logic: gray ticks for sent/delivered, blue ticks when read
  const getStatusIcon = (message: ChatMessage) => {
    if (socket && message.userId === socket.id) {
      if (message.status === 'read') {
        return <DoneAllIcon sx={{ fontSize: 16, color: '#667eea', ml: 0.5 }} />;
      } else {
        return <DoneAllIcon sx={{ fontSize: 16, color: 'rgba(255,255,255,0.5)', ml: 0.5 }} />;
      }
    }
    return null;
  };

  const getAvatarColor = (username: string) => {
    const colors = [
      '#667eea', '#fd79a8', '#fdcb6e', '#00b894', 
      '#e17055', '#a29bfe', '#fd79a8', '#55efc4'
    ];
    const index = username.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) % colors.length;
    return colors[index];
  };

  // Login Dialog
  if (!authenticated) {
    return (
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Box className="login-background">
          <Dialog 
            open={loginOpen} 
            maxWidth="sm" 
            fullWidth
            PaperProps={{
              className: 'login-dialog',
              sx: {
                borderRadius: 6,
                background: 'rgba(15, 15, 35, 0.95)',
                backdropFilter: 'blur(40px)',
                border: '1px solid rgba(102, 126, 234, 0.3)',
              }
            }}
          >
            <DialogTitle sx={{ textAlign: 'center', pb: 1 }}>
              <Box className="login-header">
                <Box className="chat-logo">✨</Box>
                <Typography variant="h4" component="h2" className="gradient-text" fontWeight="bold">
                  Nexus Chat
                </Typography>
                <Typography variant="subtitle1" sx={{ 
                  color: 'rgba(255, 255, 255, 0.7)', 
                  mt: 1,
                  fontSize: '1.1rem'
                }}>
                  Where conversations come alive
                </Typography>
              </Box>
            </DialogTitle>
            <DialogContent sx={{ px: 4 }}>
              <Box sx={{ mt: 2 }}>
                <TextField
                  fullWidth
                  label="Username"
                  value={username}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setUsername(e.target.value)}
                  margin="normal"
                  variant="outlined"
                  className="modern-input"
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <PersonIcon sx={{ color: '#667eea' }} />
                      </InputAdornment>
                    ),
                  }}
                  sx={{
                    '& .MuiOutlinedInput-root': {
                      color: 'white',
                      '& fieldset': {
                        borderColor: 'rgba(102, 126, 234, 0.3)',
                      },
                      '&:hover fieldset': {
                        borderColor: 'rgba(102, 126, 234, 0.6)',
                      },
                      '&.Mui-focused fieldset': {
                        borderColor: '#667eea',
                      },
                    },
                    '& .MuiInputLabel-root': {
                      color: 'rgba(255, 255, 255, 0.7)',
                    },
                  }}
                  onKeyPress={(e: React.KeyboardEvent<HTMLInputElement>) => e.key === 'Enter' && document.getElementById('password-field')?.focus()}
                />
                <TextField
                  fullWidth
                  label="Password"
                  type="password"
                  value={password}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
                  margin="normal"
                  variant="outlined"
                  className="modern-input"
                  id="password-field"
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <LockIcon sx={{ color: '#667eea' }} />
                      </InputAdornment>
                    ),
                  }}
                  sx={{
                    '& .MuiOutlinedInput-root': {
                      color: 'white',
                      '& fieldset': {
                        borderColor: 'rgba(102, 126, 234, 0.3)',
                      },
                      '&:hover fieldset': {
                        borderColor: 'rgba(102, 126, 234, 0.6)',
                      },
                      '&.Mui-focused fieldset': {
                        borderColor: '#667eea',
                      },
                    },
                    '& .MuiInputLabel-root': {
                      color: 'rgba(255, 255, 255, 0.7)',
                    },
                  }}
                  onKeyPress={(e: React.KeyboardEvent<HTMLInputElement>) => e.key === 'Enter' && handleLogin()}
                />
              </Box>
            </DialogContent>
            <DialogActions sx={{ p: 4, pt: 2 }}>
              <Button 
                onClick={handleLogin} 
                variant="contained" 
                fullWidth
                size="large"
                className="login-button"
                disabled={!connected || !username.trim() || !password.trim()}
                sx={{
                  py: 1.5,
                  background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                  boxShadow: '0 8px 32px rgba(102, 126, 234, 0.4)',
                  '&:hover': {
                    background: 'linear-gradient(135deg, #5f3dc4 0%, #667eea 100%)',
                    transform: 'translateY(-2px)',
                    boxShadow: '0 12px 40px rgba(102, 126, 234, 0.5)',
                  }
                }}
              >
                {connected ? '🚀 Enter Nexus' : '⏳ Connecting...'}
              </Button>
            </DialogActions>
          </Dialog>
        </Box>
      </ThemeProvider>
    );
  }

  // Main Chat Interface
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Box className="chat-container">
        {/* Header */}
        <AppBar position="static" className="chat-header" elevation={0}>
          <Toolbar sx={{ 
            background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
            borderBottom: '1px solid rgba(255, 255, 255, 0.1)'
          }}>
            <Avatar 
              sx={{ 
                background: getAvatarColor(username),
                mr: 2,
                width: 44,
                height: 44,
                fontSize: '1.3rem',
                fontWeight: 'bold',
                border: '2px solid rgba(255, 255, 255, 0.2)'
              }}
            >
              {username.charAt(0).toUpperCase()}
            </Avatar>
            <Box sx={{ flexGrow: 1 }}>
              <Typography variant="h6" className="header-title" sx={{
                background: 'linear-gradient(45deg, #ffffff, #f0f8ff)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                backgroundClip: 'text'
              }}>
                Nexus Chat
              </Typography>
              <Typography variant="caption" sx={{ opacity: 0.9, color: '#e8f4fd' }}>
                Welcome back, {username}
              </Typography>
            </Box>
            
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
              <Badge 
                badgeContent={onlineUsers.length} 
                sx={{
                  '& .MuiBadge-badge': {
                    background: 'linear-gradient(45deg, #fd79a8, #fdcb6e)',
                    color: 'white',
                    fontWeight: 'bold'
                  }
                }}
              >
                <Chip 
                  icon={<PersonIcon />} 
                  label="Online"
                  className="status-chip"
                  size="small"
                  sx={{
                    background: 'rgba(255, 255, 255, 0.15)',
                    color: 'white',
                    fontWeight: 600,
                    backdropFilter: 'blur(10px)',
                    border: '1px solid rgba(255, 255, 255, 0.2)'
                  }}
                />
              </Badge>
            </Box>
          </Toolbar>
        </AppBar>

        {/* Main Content - Full Width Chat */}
        <Box sx={{ 
          display: 'flex', 
          flexGrow: 1, 
          height: 'calc(100vh - 64px)',
          p: 3,
          background: 'linear-gradient(135deg, #0f0f23 0%, #1a1a3a 100%)'
        }}>
          {/* Chat Area - Now takes full width */}
          <Box sx={{ 
            width: '100%',
            display: 'flex', 
            flexDirection: 'column',
            gap: 3
          }}>
            {/* Messages */}
            <Paper className="messages-paper" elevation={0} sx={{
              flexGrow: 1,
              overflow: 'auto',
              background: 'rgba(255, 255, 255, 0.03)',
              backdropFilter: 'blur(20px)',
              borderRadius: '24px',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              boxShadow: '0 8px 32px rgba(0, 0, 0, 0.3)'
            }}>
              <List sx={{ px: 2, py: 2 }}>
                {messages.map((message, index) => (
                  <ListItem 
                    key={message.id}
                    className={`message-item ${message.type}`}
                    sx={{
                      display: 'flex',
                      justifyContent: message.type === 'system' ? 'center' : 
                                     (socket && message.userId === socket.id ? 'flex-end' : 'flex-start'),
                      py: 1,
                      px: 1,
                    }}
                  >
                    <Card 
                      className={`message-card ${socket && message.userId === socket.id ? 'own-message' : 'other-message'}`}
                      sx={{
                        maxWidth: message.type === 'system' ? 'auto' : '75%',
                        minWidth: message.type === 'system' ? 'auto' : '120px',
                        width: 'auto',
                      }}
                    >
                      <CardContent className="message-content" sx={{ p: '16px !important' }}>
                        {/* Show sender info only for other users' messages */}
                        {message.type !== 'system' && socket && message.userId !== socket.id && (
                          <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                            <Avatar 
                              sx={{ 
                                background: getAvatarColor(message.username),
                                width: 24,
                                height: 24,
                                fontSize: '0.8rem',
                                mr: 1,
                                border: '1px solid rgba(255, 255, 255, 0.2)'
                              }}
                            >
                              {message.username.charAt(0).toUpperCase()}
                            </Avatar>
                            <Typography 
                              variant="caption" 
                              className="message-sender"
                              fontWeight="600"
                              sx={{ 
                                fontSize: '0.75rem',
                                color: 'rgba(255, 255, 255, 0.8)'
                              }}
                            >
                              {message.username}
                            </Typography>
                          </Box>
                        )}
                        
                        <Typography variant="body2" className="message-text" sx={{ 
                          mb: 1,
                          lineHeight: 1.5,
                          color: socket && message.userId === socket.id ? 'white' : 'rgba(255, 255, 255, 0.9)'
                        }}>
                          {formatMessageContent(message)}
                        </Typography>
                        
                        {/* Message footer with time and status */}
                        <Box className="message-footer" sx={{ 
                          display: 'flex', 
                          justifyContent: socket && message.userId === socket.id ? 'flex-end' : 'flex-start',
                          alignItems: 'center', 
                          gap: 0.5,
                          mt: 1
                        }}>
                          <Typography variant="caption" className="message-time" sx={{ 
                            fontSize: '0.7rem', 
                            opacity: 0.7,
                            color: socket && message.userId === socket.id ? 'rgba(255,255,255,0.8)' : 'rgba(255,255,255,0.6)'
                          }}>
                            {formatTime(message.timestamp)}
                          </Typography>
                          {getStatusIcon(message)}
                        </Box>
                      </CardContent>
                    </Card>
                  </ListItem>
                ))}
              </List>
              
              {/* Typing Indicator */}
              {typingUsers.length > 0 && (
                <Box className="typing-indicator" sx={{
                  mx: 3,
                  mb: 2,
                  p: 2,
                  background: 'rgba(102, 126, 234, 0.1)',
                  backdropFilter: 'blur(10px)',
                  borderRadius: '16px',
                  border: '1px solid rgba(102, 126, 234, 0.2)'
                }}>
                  <Box className="typing-dots" sx={{ display: 'flex', gap: 0.5 }}>
                    <span></span>
                    <span></span>
                    <span></span>
                  </Box>
                  <Typography variant="caption" sx={{ ml: 1, color: 'rgba(255, 255, 255, 0.8)' }}>
                    {typingUsers.join(', ')} {typingUsers.length === 1 ? 'is' : 'are'} typing...
                  </Typography>
                </Box>
              )}
              
              <div ref={messagesEndRef} />
            </Paper>

            {/* Message Input */}
            <Paper className="input-container" elevation={0} sx={{
              background: 'rgba(255, 255, 255, 0.05)',
              backdropFilter: 'blur(20px)',
              borderRadius: '20px',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              boxShadow: '0 8px 32px rgba(0, 0, 0, 0.3)'
            }}>
              <Box className="input-box" sx={{
                display: 'flex',
                gap: 2,
                alignItems: 'center',
                padding: 3
              }}>
                <TextField
                  fullWidth
                  placeholder="Type your message..."
                  value={currentMessage}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                    setCurrentMessage(e.target.value);
                    handleTyping();
                  }}
                  onKeyPress={(e: React.KeyboardEvent<HTMLInputElement>) => e.key === 'Enter' && handleSendMessage()}
                  variant="outlined"
                  className="message-input"
                  size="medium"
                  sx={{
                    '& .MuiOutlinedInput-root': {
                      borderRadius: '16px',
                      background: 'rgba(255, 255, 255, 0.08)',
                      backdropFilter: 'blur(10px)',
                      color: 'white',
                      '& fieldset': {
                        borderColor: 'rgba(255, 255, 255, 0.2)',
                      },
                      '&:hover fieldset': {
                        borderColor: 'rgba(102, 126, 234, 0.5)',
                      },
                      '&.Mui-focused fieldset': {
                        borderColor: '#667eea',
                        borderWidth: '2px'
                      },
                    },
                    '& .MuiOutlinedInput-input::placeholder': {
                      color: 'rgba(255, 255, 255, 0.6)',
                      opacity: 1
                    }
                  }}
                />
                <Tooltip title={isRecording ? "Recording..." : "Voice message"}>
                  <IconButton 
                    className={`voice-button ${isRecording ? 'recording' : ''}`}
                    onClick={handleVoiceMessage}
                    disabled={isRecording}
                    sx={{
                      background: 'linear-gradient(135deg, #fd79a8, #fdcb6e)',
                      color: 'white',
                      width: 48,
                      height: 48,
                      boxShadow: '0 4px 16px rgba(253, 121, 168, 0.4)',
                      '&:hover': {
                        background: 'linear-gradient(135deg, #e84393, #fd79a8)',
                        transform: 'translateY(-2px)',
                        boxShadow: '0 6px 20px rgba(253, 121, 168, 0.5)'
                      }
                    }}
                  >
                    <MicIcon />
                  </IconButton>
                </Tooltip>
                <Button 
                  variant="contained" 
                  onClick={handleSendMessage}
                  disabled={!currentMessage.trim()}
                  className="send-button"
                  endIcon={<SendIcon />}
                  sx={{
                    borderRadius: '16px',
                    background: 'linear-gradient(135deg, #667eea, #764ba2)',
                    px: 3,
                    py: 1.5,
                    boxShadow: '0 4px 16px rgba(102, 126, 234, 0.4)',
                    '&:hover': {
                      background: 'linear-gradient(135deg, #5f3dc4, #667eea)',
                      transform: 'translateY(-2px)',
                      boxShadow: '0 6px 20px rgba(102, 126, 234, 0.5)'
                    }
                  }}
                >
                  Send
                </Button>
              </Box>
            </Paper>
          </Box>
        </Box>
      </Box>
    </ThemeProvider>
  );
};

export default App;