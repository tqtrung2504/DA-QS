import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { messageService, type UserInfo } from '../services/messageService';
import { auth } from '../shared/firebase-config';
import { format } from 'date-fns';
import { vi } from 'date-fns/locale';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { ref, onChildAdded, off, push, serverTimestamp, get, set, update, onValue } from 'firebase/database';
import { realtimeDb } from '../shared/firebase-config';
import { onAuthStateChanged } from 'firebase/auth';

const AdminMailbox: React.FC = () => {
  const [users, setUsers] = useState<UserInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchEmail, setSearchEmail] = useState('');
  const [searchResult, setSearchResult] = useState<UserInfo | null>(null);
  const [showChat, setShowChat] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserInfo | null>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [unreadCounts, setUnreadCounts] = useState<{[key: string]: number}>({});
  const [unreadCount, setUnreadCount] = useState(0);

  // Lắng nghe thay đổi authentication state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        console.log('DEBUG AdminMailbox - User authenticated:', user.uid);
        setCurrentUser(user);
      } else {
        console.log('DEBUG AdminMailbox - User not authenticated');
        setCurrentUser(null);
      }
    });
    return () => unsubscribe();
  }, []);

  // Cache key cho danh sách users
  const USERS_CACHE_KEY = 'mailbox_users_cache';
  const CACHE_DURATION = 5 * 60 * 1000; // 5 phút

  // Lấy danh sách tất cả users với caching
  useEffect(() => {
    const loadUsers = async () => {
      try {
        setLoading(true);
        // Lấy user hiện tại
        const user = auth.currentUser;
        if (!user) return;

        setCurrentUser(user);
        
        // Kiểm tra cache trước
        const cachedData = localStorage.getItem(USERS_CACHE_KEY);
        if (cachedData) {
          try {
            const { users: cachedUsers, timestamp } = JSON.parse(cachedData);
            const now = Date.now();
            if (now - timestamp < CACHE_DURATION) {
              // Cache còn hiệu lực, sử dụng cache
              const filteredUsers = cachedUsers.filter((u: UserInfo) => u.uid !== user.uid);
              setUsers(filteredUsers);
              setLoading(false);
              
              // Load unread counts trong background
              loadUnreadCounts(filteredUsers);
              
              // Refresh cache trong background nếu gần hết hạn
              if (now - timestamp > CACHE_DURATION * 0.8) {
                loadUsersFromAPI(user, true); // Load trong background
              }
              return;
            }
          } catch (e) {
            console.warn('Lỗi khi đọc cache:', e);
          }
        }
        
        // Load từ API
        await loadUsersFromAPI(user, false);
      } catch (error) {
        console.error('Lỗi khi tải danh sách users:', error);
        toast.error('Lỗi khi tải danh sách người dùng');
      } finally {
        setLoading(false);
      }
    };

    const loadUsersFromAPI = async (currentUser: any, background: boolean = false) => {
      try {
        // Lấy danh sách users từ API
        const response = await axios.get('https://admin-api.site/api/users/all');
        const allUsers = response.data.map((u: any) => ({
          uid: u.uid,
          email: u.email,
          username: u.username,
          displayName: u.displayName || `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.username,
          photoURL: u.photoURL || u.imageUrl || `https://picsum.photos/seed/${u.uid}/40/40`,
          role: u.role
        }));
        
        // Lưu vào cache
        localStorage.setItem(USERS_CACHE_KEY, JSON.stringify({
          users: allUsers,
          timestamp: Date.now()
        }));
        
        // Loại bỏ user hiện tại khỏi danh sách
        const filteredUsers = allUsers.filter((u: UserInfo) => u.uid !== currentUser.uid);
        
        if (!background) {
          setUsers(filteredUsers);
        } else {
          // Background update - chỉ update nếu danh sách thay đổi
          setUsers(prev => {
            const prevUids = new Set(prev.map(u => u.uid));
            const newUids = new Set(filteredUsers.map(u => u.uid));
            if (prevUids.size !== newUids.size || 
                ![...prevUids].every(uid => newUids.has(uid))) {
              return filteredUsers;
            }
            return prev;
          });
        }
        
        // Load unread counts
        loadUnreadCounts(filteredUsers);
      } catch (error) {
        console.error('Lỗi khi load users từ API:', error);
        if (!background) {
          throw error;
        }
      }
    };

    const loadUnreadCounts = async (usersList: UserInfo[]) => {
      // Load unread counts song song thay vì tuần tự
      try {
        const countPromises = usersList.map(async (u) => {
          try {
            const count = await messageService.getUnreadCount(u.uid);
            return { uid: u.uid, count };
          } catch (error) {
            return { uid: u.uid, count: 0 };
          }
        });
        
        const results = await Promise.all(countPromises);
        const counts: {[key: string]: number} = {};
        results.forEach(({ uid, count }) => {
          counts[uid] = count;
        });
        setUnreadCounts(counts);
      } catch (error) {
        console.error('Lỗi khi load unread counts:', error);
        // Set tất cả về 0 nếu có lỗi
        const counts: {[key: string]: number} = {};
        usersList.forEach(u => counts[u.uid] = 0);
        setUnreadCounts(counts);
      }
    };

    loadUsers();
  }, []);

  // Lắng nghe tất cả conversationId liên quan đến currentUser để tính unreadCount
  useEffect(() => {
    if (!currentUser) return;
    // Lấy tất cả conversationId có liên quan đến currentUser
    const messagesRef = ref(realtimeDb, 'messages');
    let lastProcessedTimestamp = Date.now(); // Track timestamp để chỉ thông báo tin nhắn thực sự mới
    
    const handle = onValue(messagesRef, (snapshot) => {
      let count = 0;
      if (snapshot.exists()) {
        const allConvs = snapshot.val();
        Object.values(allConvs).forEach((conv: any) => {
          Object.values(conv).forEach((msg: any) => {
            if (!msg.isRead && msg.receiverId === currentUser.uid) {
              count++;
              // Chỉ thông báo nếu là tin nhắn thực sự mới (sau khi listener được setup)
              // và không phải khi đang mở chat với người gửi đó
              if (msg.timestamp > lastProcessedTimestamp && 
                  (!showChat || selectedUser?.uid !== msg.senderId)) {
                // Tìm username của sender từ danh sách users
                const sender = users.find(u => u.uid === msg.senderId);
                const senderName = sender?.username || sender?.email || msg.senderId;
                toast.info(`Bạn có tin nhắn mới từ ${senderName}: "${msg.content}"`);
              }
            }
          });
        });
      }
      lastProcessedTimestamp = Date.now();
      setUnreadCount(count);
    });
    return () => handle();
  }, [currentUser, showChat, selectedUser, users]);

  // Debounce search - tự động tìm kiếm sau 500ms khi user ngừng gõ
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (searchEmail.trim()) {
        handleSearchUser();
      } else {
        setSearchResult(null);
      }
    }, 500); // Debounce 500ms

    return () => clearTimeout(timeoutId);
  }, [searchEmail]);

  // Tìm user theo email
  const handleSearchUser = async () => {
    if (!searchEmail.trim()) {
      setSearchResult(null);
      return;
    }
    // Nếu là email
    if (searchEmail.includes('@')) {
      try {
        const result = await messageService.findUserByEmail(searchEmail);
        if (result.found && result.userId) {
          const userInfo = await messageService.getUserInfo(result.userId);
          setSearchResult(userInfo);
          toast.success('Tìm thấy người dùng!');
        } else {
          setSearchResult(null);
          toast.warning(result.message || 'Không tìm thấy người dùng');
        }
      } catch (error: any) {
        console.error('Lỗi khi tìm user:', error);
        toast.error(error.message || 'Lỗi khi tìm kiếm');
      }
    } else {
      // Tìm trong danh sách users hiện có (tìm theo username, email, hoặc displayName)
      const searchLower = searchEmail.trim().toLowerCase();
      const found = users.find(u => 
        (u.username && u.username.toLowerCase().includes(searchLower)) ||
        (u.email && u.email.toLowerCase().includes(searchLower)) ||
        (u.displayName && u.displayName.toLowerCase().includes(searchLower))
      );
      if (found) {
        setSearchResult(found);
        toast.success('Tìm thấy người dùng!');
      } else {
        setSearchResult(null);
        toast.warning('Không tìm thấy người dùng');
      }
    }
  };

  // Mở chat với user
  const handleOpenChat = (user: UserInfo) => {
    setSelectedUser(user);
    setShowChat(true);
  };

  return (
    <div className="max-w-6xl mx-auto">
      <div className="bg-white rounded-xl shadow-lg overflow-hidden">
        {/* Header */}
        <div className="p-6 border-b border-slate-200">
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            📧 Hộp thư Admin
          </h1>
          <p className="text-slate-600 mt-1">Gửi tin nhắn cho người dùng trong hệ thống</p>
        </div>

        {/* Search Section */}
        <div className="p-6 border-b border-slate-200 bg-slate-50">
          <div className="flex gap-4 items-end">
            <div className="flex-1">
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Tìm kiếm người dùng (email, username, tên)
              </label>
              <input
                type="text"
                value={searchEmail}
                onChange={(e) => setSearchEmail(e.target.value)}
                placeholder="Nhập email, username hoặc tên người dùng..."
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:border-sky-500"
                onKeyPress={(e) => e.key === 'Enter' && handleSearchUser()}
              />
              <p className="text-xs text-slate-500 mt-1">Tự động tìm kiếm sau 0.5 giây</p>
            </div>
            <button
              onClick={handleSearchUser}
              className="px-6 py-2 bg-sky-500 text-white rounded-lg hover:bg-sky-600 transition-colors font-medium"
            >
              Tìm kiếm
            </button>
          </div>

          {/* Search Result */}
          {searchResult && (
            <div className="mt-4 p-4 bg-white rounded-lg border border-slate-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <img
                    src={searchResult.photoURL || `https://picsum.photos/seed/${searchResult.uid}/40/40`}
                    alt={searchResult.displayName}
                    className="w-10 h-10 rounded-full"
                  />
                  <div>
                    <h3 className="font-medium text-slate-800">{searchResult.username || searchResult.email}</h3>
                    <p className="text-sm text-slate-600">{searchResult.email}</p>
                    <span className="inline-block px-2 py-1 text-xs bg-slate-100 text-slate-600 rounded-full mt-1">
                      {searchResult.role}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => handleOpenChat(searchResult)}
                  className="px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition-colors font-medium flex items-center gap-2"
                >
                  <span>💬</span>
                  Gửi tin nhắn
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Users List */}
        <div className="p-6">
          <h2 className="text-lg font-semibold text-slate-800 mb-4">Danh sách người dùng</h2>
          
          {loading ? (
            <div className="text-center py-8">
              <div className="w-8 h-8 border-2 border-sky-500 border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
              <p className="text-slate-500">Đang tải danh sách người dùng...</p>
            </div>
          ) : users.length === 0 ? (
            <div className="text-center py-8 text-slate-500">
              <div className="text-4xl mb-4">👥</div>
              <h3 className="text-lg font-medium mb-2">Không có người dùng nào</h3>
              <p className="text-sm">Hiện tại chỉ có bạn trong hệ thống</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              {users.map((user) => (
                <div
                  key={user.uid}
                  className="flex items-center justify-between p-3 sm:p-4 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <img
                      src={user.photoURL || `https://picsum.photos/seed/${user.uid}/40/40`}
                      alt={user.displayName}
                      className="w-12 h-12 rounded-full"
                    />
                    <div>
                      <h3 className="font-medium text-slate-800">{user.username || user.email}</h3>
                      <p className="text-sm text-slate-600">{user.email}</p>
                      <span className="inline-block px-2 py-1 text-xs bg-slate-100 text-slate-600 rounded-full mt-1">
                        {user.role}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {unreadCounts[user.uid] > 0 && (
                      <span className="bg-red-500 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center font-medium">
                        {unreadCounts[user.uid]}
                      </span>
                    )}
                    <button
                      onClick={() => handleOpenChat(user)}
                      className="p-2 text-sky-500 hover:bg-sky-50 rounded-full transition-colors relative"
                      title="Gửi tin nhắn"
                    >
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                      </svg>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Chat Modal */}
      {showChat && selectedUser && (
        <ChatModal
          user={selectedUser}
          currentUser={currentUser}
          onClose={() => {
            setShowChat(false);
            setSelectedUser(null);
          }}
        />
      )}

      <ToastContainer position="top-right" />
    </div>
  );
};

// Chat Modal Component
interface ChatModalProps {
  user: UserInfo;
  currentUser: any;
  onClose: () => void;
}

const ChatModal: React.FC<ChatModalProps> = ({ user, currentUser, onClose }) => {
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState<any[]>([]);
  const [sending, setSending] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);

  // Hàm tạo conversationId duy nhất giữa 2 user
  const getConversationId = (uid1: string, uid2: string) => {
    const id = [uid1, uid2].sort().join('_');
    console.log('DEBUG conversationId:', id, 'uid1:', uid1, 'uid2:', uid2);
    return id;
  };

  // Đánh dấu đã đọc tất cả tin nhắn khi mở chat
  const markAllAsRead = (msgs: any[]) => {
    if (!conversationId || !currentUser) return;
    msgs.forEach((msg) => {
      if (!msg.isRead && msg.receiverId === currentUser.uid) {
        const msgRef = ref(realtimeDb, `messages/${conversationId}/${msg.id}`);
        update(msgRef, { isRead: true });
      }
    });
  };

  // Lắng nghe realtime tin nhắn
  useEffect(() => {
    if (!currentUser || !user) return;
    const convId = getConversationId(currentUser.uid, user.uid);
    setConversationId(convId);
    console.log('DEBUG useEffect - lắng nghe conversationId:', convId);
    const messagesRef = ref(realtimeDb, `messages/${convId}`);
    setMessages([]); // clear khi đổi user
    
    // Load tất cả tin nhắn hiện có trước
    const unsubscribeValue = onValue(messagesRef, (snapshot) => {
      if (snapshot.exists()) {
        const allMsgs = Object.values(snapshot.val()) as any[];
        // Sắp xếp theo timestamp
        allMsgs.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
        setMessages(allMsgs);
        // Đánh dấu đã đọc tất cả
        markAllAsRead(allMsgs);
      } else {
        setMessages([]);
      }
    });
    
    // Lắng nghe tin nhắn mới
    let listenerSetupTime = Date.now(); // Track thời gian setup listener
    let initialLoadComplete = false;
    
    // Đánh dấu đã load xong tin nhắn hiện có
    const checkInitialLoad = setTimeout(() => {
      initialLoadComplete = true;
    }, 2000); // Sau 2 giây coi như đã load xong
    
    const handleNewMessage = (snapshot: any) => {
      const msg = snapshot.val();
      setMessages((prev) => {
        // Kiểm tra xem tin nhắn đã tồn tại chưa
        if (prev.some((m) => m.id === msg.id)) return prev;
        
        // Chỉ thông báo nếu:
        // 1. Là tin nhắn gửi đến mình
        // 2. Chưa đọc
        // 3. Đã load xong tin nhắn ban đầu (tránh thông báo khi load lại)
        // 4. Timestamp sau khi setup listener (tin nhắn thực sự mới)
        if (msg.senderId !== currentUser.uid && 
            !msg.isRead && 
            initialLoadComplete &&
            msg.timestamp > listenerSetupTime) {
          toast.info(`Bạn có tin nhắn mới từ ${user.username || user.email}: "${msg.content}"`);
        }
        
        // Thêm tin nhắn mới và sắp xếp lại
        const newMsgs = [...prev, msg].sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
        setTimeout(() => markAllAsRead(newMsgs), 0);
        return newMsgs;
      });
    };
    
    const unsubscribeNewMessage = onChildAdded(messagesRef, handleNewMessage);
    
    return () => {
      clearTimeout(checkInitialLoad);
      unsubscribeValue();
      off(messagesRef, 'child_added', handleNewMessage);
      // Gọi unsubscribe function nếu có
      if (typeof unsubscribeNewMessage === 'function') {
        unsubscribeNewMessage();
      }
    };
  }, [currentUser, user]);

  // Gửi tin nhắn lên Realtime Database
  const handleSendMessage = async () => {
    if (!message.trim() || !currentUser || !conversationId) {
      console.warn('Cannot send message:', { message: message.trim(), currentUser: !!currentUser, conversationId });
      return;
    }
    
    const messageContent = message.trim();
    setSending(true);
    setMessage(''); // Clear input ngay để user có thể gõ tiếp
    
    // Timeout để đảm bảo setSending(false) luôn được gọi sau 5 giây
    const timeoutId = setTimeout(() => {
      console.warn('Send message timeout, resetting sending state');
      setSending(false);
    }, 5000);
    
    try {
      // Verify authentication state trước khi gửi
      const authUser = auth.currentUser;
      if (!authUser) {
        throw new Error('User chưa đăng nhập. Vui lòng đăng nhập lại.');
      }
      
      if (!currentUser || currentUser.uid !== authUser.uid) {
        console.warn('DEBUG - currentUser không khớp với auth.currentUser');
        console.warn('DEBUG - currentUser.uid:', currentUser?.uid);
        console.warn('DEBUG - authUser.uid:', authUser.uid);
      }
      
      const senderId = authUser.uid;
      console.log('DEBUG gửi message vào conversationId:', conversationId);
      console.log('DEBUG auth.currentUser.uid:', senderId);
      console.log('DEBUG currentUser.uid:', currentUser?.uid);
      console.log('DEBUG receiverId:', user.uid);
      console.log('DEBUG messageContent:', messageContent);
      
      const messagesRef = ref(realtimeDb, `messages/${conversationId}`);
      const newMsgRef = push(messagesRef);
      const msgId = newMsgRef.key;
      
      if (!msgId) {
        throw new Error('Không thể tạo message ID');
      }
      
      const msgData = {
        id: msgId,
        conversationId,
        senderId: senderId, // Sử dụng authUser.uid thay vì currentUser.uid
        receiverId: user.uid,
        content: messageContent,
        timestamp: Date.now(),
        isRead: false,
      };
      
      console.log('DEBUG msgData:', msgData);
      console.log('DEBUG senderId === authUser.uid:', senderId === authUser.uid);
      
      // Thêm tin nhắn vào state ngay lập tức để hiển thị
      const optimisticMessage = { ...msgData };
      setMessages((prev) => {
        // Kiểm tra xem đã có chưa
        if (prev.some((m) => m.id === msgId)) return prev;
        return [...prev, optimisticMessage].sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
      });
      
      // Gửi tin nhắn lên Firebase với timeout
      await Promise.race([
        set(newMsgRef, msgData),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), 3000))
      ]);
      
      console.log('Message sent successfully to Firebase:', msgId);
      clearTimeout(timeoutId);
      
    } catch (error: any) {
      console.error('Lỗi khi gửi tin nhắn:', error);
      
      // Xử lý lỗi permission denied
      if (error.code === 'PERMISSION_DENIED' || error.message?.includes('PERMISSION_DENIED')) {
        toast.error('Không có quyền gửi tin nhắn. Vui lòng kiểm tra Firebase Realtime Database Rules.');
        console.error('PERMISSION_DENIED - Có thể do:');
        console.error('1. Firebase Realtime Database Rules chưa được cập nhật');
        console.error('2. User chưa đăng nhập đúng cách');
        console.error('3. senderId không khớp với auth.uid');
        console.error('Hãy kiểm tra file FIREBASE_RULES_UPDATE.md để cập nhật rules');
      } else {
        toast.error(error.message || 'Lỗi khi gửi tin nhắn');
      }
      
      // Khôi phục message nếu gửi thất bại
      setMessage(messageContent);
      clearTimeout(timeoutId);
    } finally {
      setSending(false);
    }
  };

  // Scroll đến cuối khi có tin nhắn mới
  useEffect(() => {
    const chatBox = document.querySelector('.flex-1.p-4.overflow-y-auto');
    if (chatBox) {
      setTimeout(() => { chatBox.scrollTop = chatBox.scrollHeight; }, 100);
    }
  }, [messages]);

  // Khi mở chat, đánh dấu đã đọc tất cả
  useEffect(() => {
    if (!conversationId || !currentUser) return;
    const messagesRef = ref(realtimeDb, `messages/${conversationId}`);
    onValue(messagesRef, (snap) => {
      const allMsgs = snap.exists() ? Object.values(snap.val()) : [];
      allMsgs.forEach((msg: any) => {
        if (!msg.isRead && msg.receiverId === currentUser.uid) {
          const msgRef = ref(realtimeDb, `messages/${conversationId}/${msg.id}`);
          update(msgRef, { isRead: true });
        }
      });
    });
  }, [conversationId, currentUser]);

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl h-96 flex flex-col">
        {/* Header */}
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <img
              src={user.photoURL || `https://picsum.photos/seed/${user.uid}/40/40`}
              alt={user.username || user.email}
              className="w-10 h-10 rounded-full"
            />
            <div>
              <h3 className="font-medium text-slate-800">{user.username || user.email}</h3>
              <p className="text-sm text-slate-600">{user.email}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 p-4 overflow-y-auto">
          {messages.length === 0 ? (
            <div className="text-center text-slate-500 mt-8">
              <div className="text-4xl mb-4">💬</div>
              <p>Chưa có tin nhắn nào</p>
              <p className="text-sm">Bắt đầu cuộc trò chuyện với {user.username || user.email}</p>
            </div>
          ) : (
            <div className="space-y-4">
              {messages.sort((a, b) => a.timestamp - b.timestamp).map((msg, index) => (
                <div
                  key={msg.id || index}
                  className={`flex ${msg.senderId === currentUser?.uid ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-xs px-4 py-2 rounded-lg ${
                      msg.senderId === currentUser?.uid
                        ? 'bg-sky-500 text-white'
                        : 'bg-slate-100 text-slate-800'
                    }`}
                  >
                    <p>{msg.content}</p>
                    <p className={`text-xs mt-1 ${
                      msg.senderId === currentUser?.uid ? 'text-sky-100' : 'text-slate-500'
                    }`}>
                      {format(new Date(msg.timestamp), 'HH:mm', { locale: vi })}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Input */}
        <div className="p-4 border-t border-slate-200">
          <div className="flex gap-2">
            <input
              type="text"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Nhập tin nhắn..."
              className="flex-1 px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-sky-500 focus:border-sky-500"
              onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
              disabled={sending}
            />
            <button
              onClick={handleSendMessage}
              disabled={!message.trim() || sending}
              className="px-6 py-2 bg-sky-500 text-white rounded-lg hover:bg-sky-600 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {sending ? 'Đang gửi...' : 'Gửi'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminMailbox; 