
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Users, 
  Plus, 
  ArrowUpCircle, 
  ArrowDownCircle, 
  FileText, 
  Search, 
  Mic, 
  Trash2,
  X,
  Phone,
  Home,
  Settings,
  Download,
  Upload,
  Store,
  Printer,
  Share2,
  Copy,
  CheckCircle2,
  AlertCircle,
  // Fix: Added Database icon to the imports from lucide-react
  Database
} from 'lucide-react';
import { Customer, Transaction, CustomerSummary, BusinessProfile } from './types';
import ShopManagement from './ShopManagement';
import CloudAuthGate from './cloud/CloudAuthGate';
import { formatCurrency, formatDate, generateId } from './utils/formatters';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

const APP_VERSION = "1.2.0";

// --- UI Components ---

interface ToastProps {
  message: string;
  type: 'success' | 'error';
  onClose: () => void;
}

const Toast: React.FC<ToastProps> = ({ message, type, onClose }) => {
  useEffect(() => {
    const timer = setTimeout(onClose, 3000);
    return () => clearTimeout(timer);
  }, [onClose]);

  return (
    <div className={`fixed top-20 left-1/2 -translate-x-1/2 px-6 py-3 rounded-full shadow-2xl z-[300] flex items-center gap-2 animate-bounce
      ${type === 'success' ? 'bg-green-600 text-white' : 'bg-red-600 text-white'}`}>
      {type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
      <span className="font-bold text-sm">{message}</span>
    </div>
  );
};

interface TransactionRowProps {
  transaction: Transaction;
  onDelete: (id: string) => void;
}

const TransactionRow: React.FC<TransactionRowProps> = ({ transaction, onDelete }) => (
  <div className="bg-white p-4 border-b flex justify-between items-center group active:bg-gray-50 transition-colors">
    <div className="flex-1 min-w-0">
      <div className="text-[10px] text-gray-400 mb-1">{formatDate(transaction.date)}</div>
      <div className="font-medium text-gray-800 flex items-center gap-2">
        <span className="truncate">{transaction.description || (transaction.type === 'due' ? 'বাকি' : 'জমা')}</span>
        <button 
          onClick={(e) => { e.stopPropagation(); onDelete(transaction.id); }}
          className="p-1 text-gray-300 hover:text-red-500 transition-opacity"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </div>
    <div className="text-right flex space-x-2 sm:space-x-4 shrink-0 ml-2">
      <div className="w-16 sm:w-20">
        {transaction.type === 'due' ? (
          <span className="text-red-600 font-bold">৳{transaction.amount}</span>
        ) : <span className="text-gray-200">-</span>}
      </div>
      <div className="w-16 sm:w-20">
        {transaction.type === 'payment' ? (
          <span className="text-green-600 font-bold">৳{transaction.amount}</span>
        ) : <span className="text-gray-200">-</span>}
      </div>
    </div>
  </div>
);

interface PinModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  savedPin: string;
  title?: string;
}

const PinModal: React.FC<PinModalProps> = ({ isOpen, onClose, onSuccess, savedPin, title = "নিরাপত্তা পিন দিন" }) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);

  if (!isOpen) return null;

  const handleKeypad = (num: string) => {
    if (pin.length < 4) {
      const newPin = pin + num;
      setPin(newPin);
      if (newPin.length === 4) {
        if (newPin === savedPin) {
          onSuccess();
          setPin('');
          onClose();
        } else {
          setError(true);
          setTimeout(() => {
            setError(false);
            setPin('');
          }, 500);
        }
      }
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-6 animate-fadeIn no-print">
      <div className={`bg-white w-full max-w-xs rounded-[40px] p-8 text-center shadow-2xl transition-transform ${error ? 'animate-bounce' : ''}`}>
        <div className="flex justify-end -mt-4 -mr-4">
          <button onClick={onClose} className="p-2 text-gray-400"><X size={24} /></button>
        </div>
        <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
           <CheckCircle2 className="text-blue-600" size={32} />
        </div>
        <h3 className="text-lg font-bold text-gray-800 mb-2">{title}</h3>
        
        <div className="flex justify-center space-x-4 my-8">
          {[0, 1, 2, 3].map(i => (
            <div 
              key={i} 
              className={`w-4 h-4 rounded-full border-2 border-blue-600 transition-all ${pin.length > i ? 'bg-blue-600 scale-125' : 'bg-transparent'}`}
            />
          ))}
        </div>

        {error && <p className="text-red-500 text-sm font-bold mb-4">পিন সঠিক নয়!</p>}

        <div className="grid grid-cols-3 gap-4">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'delete'].map((key, i) => (
            <button
              key={i}
              disabled={key === ''}
              onClick={() => {
                if (key === 'delete') setPin(pin.slice(0, -1));
                else if (key !== '') handleKeypad(key);
              }}
              className={`h-14 rounded-full flex items-center justify-center text-xl font-bold transition-active
                ${key === '' ? 'invisible' : 'bg-gray-100 active:bg-gray-200 active:scale-90'}
                ${key === 'delete' ? 'text-red-500' : 'text-gray-800'}`}
            >
              {key === 'delete' ? <Trash2 size={20} /> : key}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

const LocalApp: React.FC = () => {
  // State
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [isDataLoaded, setIsDataLoaded] = useState(false);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [view, setView] = useState<'list' | 'detail' | 'add-customer' | 'settings' | 'reports' | 'shop'>('list');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [securityPin, setSecurityPin] = useState('1234');
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile>({
    shopName: 'আমার খাতা',
    ownerName: '',
    phone: '',
    address: ''
  });
  
  // UI Helpers
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const showToast = (message: string, type: 'success' | 'error' = 'success') => setToast({ message, type });

  // Refs
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pdfCaptureRef = useRef<HTMLDivElement>(null);
  // Guard against rapid repeated form submissions before React re-renders.
  const transactionSubmitLock = useRef(false);
  // Keep the last successfully persisted snapshot so failed writes cannot leave
  // the visible React state ahead of the durable browser ledger.
  const lastPersistedData = useRef<{
    customers: Customer[];
    transactions: Transaction[];
    securityPin: string;
    businessProfile: BusinessProfile;
  } | null>(null);
  const skipNextSaveRef = useRef(false);

  // Modals
  const [showTransactionModal, setShowTransactionModal] = useState<'due' | 'payment' | null>(null);
  const [isVoiceLoading, setIsVoiceLoading] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [pinModal, setPinModal] = useState<{ isOpen: boolean; onConfirm: () => void; title?: string }>({ 
    isOpen: false, 
    onConfirm: () => {} 
  });

  // Persistence with Versioning
  useEffect(() => {
    try {
      const savedCustomers = localStorage.getItem('khata_customers');
      const savedTransactions = localStorage.getItem('khata_transactions');
      const savedPin = localStorage.getItem('khata_pin');
      const savedProfile = localStorage.getItem('khata_profile');

      // Validate the stored ledger before hydrating React state. A malformed or
      // partially-written value must never be treated as an empty ledger and
      // then autosaved over the original browser data.
      const parsedCustomers = savedCustomers ? JSON.parse(savedCustomers) : [];
      const parsedTransactions = savedTransactions ? JSON.parse(savedTransactions) : [];
      const parsedProfile = savedProfile ? JSON.parse(savedProfile) : {};
      if (!Array.isArray(parsedCustomers) || !Array.isArray(parsedTransactions) ||
          !parsedProfile || typeof parsedProfile !== 'object' || Array.isArray(parsedProfile) ||
          !['shopName', 'ownerName', 'phone', 'address'].every(
            key => parsedProfile[key] === undefined || typeof parsedProfile[key] === 'string'
          )) {
        throw new Error('INVALID_LEDGER_SHAPE');
      }
      const customerIds = new Set<string>();
      for (const customer of parsedCustomers) {
        if (!customer || typeof customer.id !== 'string' || !customer.id ||
            typeof customer.name !== 'string' || typeof customer.phone !== 'string' ||
            !Number.isFinite(Number(customer.openingBalance)) || Number(customer.openingBalance) < 0 ||
            customerIds.has(customer.id)) {
          throw new Error('INVALID_CUSTOMER_RECORD');
        }
        customerIds.add(customer.id);
      }
      const transactionIds = new Set<string>();
      for (const transaction of parsedTransactions) {
        if (!transaction || typeof transaction.id !== 'string' || !transaction.id ||
            transactionIds.has(transaction.id) || !customerIds.has(transaction.customerId) ||
            (transaction.type !== 'due' && transaction.type !== 'payment') ||
            !Number.isFinite(Number(transaction.amount)) || Number(transaction.amount) <= 0 ||
            typeof transaction.date !== 'string' || !Number.isFinite(Date.parse(transaction.date)) ||
            typeof transaction.description !== 'string') {
          throw new Error('INVALID_TRANSACTION_RECORD');
        }
        transactionIds.add(transaction.id);
      }

      // Only hydrate after both collections pass validation.
      setCustomers(parsedCustomers);
      setTransactions(parsedTransactions);
      if (savedPin) setSecurityPin(savedPin);
      const hydratedProfile = { ...businessProfile, ...parsedProfile } as BusinessProfile;
      const hydratedPin = savedPin || securityPin;
      setBusinessProfile(hydratedProfile);
      lastPersistedData.current = {
        customers: parsedCustomers,
        transactions: parsedTransactions,
        securityPin: hydratedPin,
        businessProfile: hydratedProfile,
      };
      
      console.log(`Amar Khata ${APP_VERSION} initialized. Data loaded successfully.`);
      setIsDataLoaded(true);
    } catch (e) {
      // Keep autosave disabled after a read/parse failure to avoid overwriting recoverable data.
      console.error("Critical error loading local storage", e);
      showToast("ডাটা লোড করতে সমস্যা হয়েছে। পুরোনো তথ্য সুরক্ষার জন্য অটো-সেভ বন্ধ রাখা হয়েছে।", "error");
    }
  }, []);

  // Re-hydrate when another signed-in device publishes a newer cloud snapshot.
  useEffect(() => {
    const refreshFromCloud = () => {
      try {
        const nextCustomers = JSON.parse(localStorage.getItem('khata_customers') || '[]');
        const nextTransactions = JSON.parse(localStorage.getItem('khata_transactions') || '[]');
        const nextProfile = JSON.parse(localStorage.getItem('khata_profile') || '{}');
        if (!Array.isArray(nextCustomers) || !Array.isArray(nextTransactions) ||
            !nextProfile || typeof nextProfile !== 'object' || Array.isArray(nextProfile)) throw new Error('INVALID_CLOUD_LEDGER');
        setCustomers(nextCustomers);
        setTransactions(nextTransactions);
        const nextPin = localStorage.getItem('khata_pin') || '1234';
        setSecurityPin(nextPin);
        const profile = { shopName: 'আমার খাতা', ownerName: '', phone: '', address: '', ...nextProfile } as BusinessProfile;
        setBusinessProfile(profile);
        lastPersistedData.current = { customers: nextCustomers, transactions: nextTransactions, securityPin: nextPin, businessProfile: profile };
        skipNextSaveRef.current = true;
      } catch (error) {
        console.error('Cloud snapshot could not be applied to customer ledger', error);
        showToast('ক্লাউডের খাতা যাচাই করা যায়নি; স্থানীয় তথ্য অপরিবর্তিত আছে।', 'error');
      }
    };
    window.addEventListener('amar-khata-cloud-updated', refreshFromCloud);
    return () => window.removeEventListener('amar-khata-cloud-updated', refreshFromCloud);
  }, []);

  useEffect(() => {
    // Never persist the initial empty React state before local data has loaded.
    if (!isDataLoaded) return;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    const keys = [
      'khata_customers',
      'khata_transactions',
      'khata_pin',
      'khata_profile',
      'khata_db_version'
    ] as const;
    const previousValues = new Map<string, string | null>();
    try {
      // Snapshot the previous values so a quota/write error cannot leave only
      // part of the ledger updated across the app's separate legacy keys.
      keys.forEach(key => previousValues.set(key, localStorage.getItem(key)));
      localStorage.setItem('khata_customers', JSON.stringify(customers));
      localStorage.setItem('khata_transactions', JSON.stringify(transactions));
      localStorage.setItem('khata_pin', securityPin);
      localStorage.setItem('khata_profile', JSON.stringify(businessProfile));
      localStorage.setItem('khata_db_version', APP_VERSION);
      lastPersistedData.current = { customers, transactions, securityPin, businessProfile };
    } catch (e) {
      for (const key of keys) {
        try {
          const previous = previousValues.get(key);
          if (previous === null) localStorage.removeItem(key);
          else if (previous !== undefined) localStorage.setItem(key, previous);
        } catch (rollbackError) {
          console.error('Failed to roll back local storage key', key, rollbackError);
        }
      }
      const persisted = lastPersistedData.current;
      if (persisted) {
        skipNextSaveRef.current = true;
        setCustomers(persisted.customers);
        setTransactions(persisted.transactions);
        setSecurityPin(persisted.securityPin);
        setBusinessProfile(persisted.businessProfile);
      }
      console.error('Failed to save Amar Khata data', e);
      showToast('ডাটা সংরক্ষণ করা যায়নি। সর্বশেষ সংরক্ষিত তথ্য দেখানো হচ্ছে।', 'error');
    }
  }, [isDataLoaded, customers, transactions, securityPin, businessProfile]);

  // Derived Data
  const customerSummaries = useMemo(() => {
    return customers.map(customer => {
      const cTrans = transactions.filter(t => t.customerId === customer.id);
      const totalDue = cTrans.filter(t => t.type === 'due').reduce((acc, t) => acc + t.amount, 0) + (Number(customer.openingBalance) || 0);
      const totalPayment = cTrans.filter(t => t.type === 'payment').reduce((acc, t) => acc + t.amount, 0);
      return {
        ...customer,
        totalDue,
        totalPayment,
        balance: totalDue - totalPayment
      };
    });
  }, [customers, transactions]);

  const filteredCustomers = customerSummaries.filter(c => 
    c.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    c.phone.includes(searchQuery)
  );

  const activeCustomer = useMemo(() => 
    customerSummaries.find(c => c.id === selectedCustomerId), 
    [customerSummaries, selectedCustomerId]
  );

  const activeTransactions = useMemo(() => 
    transactions
      .filter(t => t.customerId === selectedCustomerId)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [transactions, selectedCustomerId]
  );

  // Actions
  const addCustomer = (name: string, phone: string, openingBalance: number) => {
    const cleanName = name.trim();
    const cleanPhone = phone.trim();
    const opening = Number(openingBalance);
    if (!cleanName || !Number.isFinite(opening) || opening < 0) {
      showToast('সঠিক নাম ও শুরুর বকেয়া লিখুন', 'error');
      return;
    }
    if (customers.some(c => c.phone.trim() && c.phone.trim() === cleanPhone)) {
      showToast('এই মোবাইল নম্বরে কাস্টমার আগে থেকেই আছে', 'error');
      return;
    }
    const newCustomer: Customer = {
      id: generateId(),
      name: cleanName,
      phone: cleanPhone,
      openingBalance: opening,
      createdAt: new Date().toISOString(),
    };
    setCustomers(prev => [...prev, newCustomer]);
    showToast("কাস্টমার যোগ করা হয়েছে");
    setView('list');
  };

  const addTransaction = (type: 'due' | 'payment', amount: number, description: string, date: string) => {
    if (transactionSubmitLock.current) return;
    transactionSubmitLock.current = true;
    const safeAmount = Number(amount);
    if (!selectedCustomerId || !customers.some(c => c.id === selectedCustomerId)) {
      transactionSubmitLock.current = false;
      showToast('কাস্টমার নির্বাচন পাওয়া যায়নি', 'error');
      return;
    }
    if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
      transactionSubmitLock.current = false;
      showToast('টাকার পরিমাণ শূন্যের বেশি হতে হবে', 'error');
      return;
    }
    const transactionDate = date ? new Date(date) : new Date();
    if (!Number.isFinite(transactionDate.getTime())) {
      transactionSubmitLock.current = false;
      showToast('লেনদেনের সঠিক তারিখ দিন', 'error');
      return;
    }
    const newTransaction: Transaction = {
      id: generateId(),
      customerId: selectedCustomerId,
      type,
      amount: safeAmount,
      description: String(description || '').trim(),
      date: transactionDate.toISOString(),
    };
    setTransactions(prev => [...prev, newTransaction]);
    showToast("লেনদেন সংরক্ষণ করা হয়েছে");
    setShowTransactionModal(null);
  };

  const handleSecureDeleteCustomer = (id: string) => {
    setPinModal({
      isOpen: true,
      title: "কাস্টমার মুছতে পিন দিন",
      onConfirm: () => {
        try {
          localStorage.setItem('khata_pre_delete_backup', JSON.stringify({ customers, transactions, securityPin, businessProfile, backupDate: new Date().toISOString(), reason: 'customer-delete' }));
        } catch (e) {
          showToast('নিরাপত্তা ব্যাকআপ তৈরি হয়নি, তাই মুছে ফেলা বাতিল করা হয়েছে', 'error');
          return;
        }
        setCustomers(prev => prev.filter(c => c.id !== id));
        setTransactions(prev => prev.filter(t => t.customerId !== id));
        showToast("কাস্টমার মুছে ফেলা হয়েছে");
        setView('list');
      }
    });
  };

  const handleSecureDeleteTransaction = (id: string) => {
    setPinModal({
      isOpen: true,
      title: "লেনদেন মুছতে পিন দিন",
      onConfirm: () => {
        try {
          localStorage.setItem('khata_pre_delete_backup', JSON.stringify({ customers, transactions, securityPin, businessProfile, backupDate: new Date().toISOString(), reason: 'transaction-delete' }));
        } catch (e) {
          showToast('নিরাপত্তা ব্যাকআপ তৈরি হয়নি, তাই মুছে ফেলা বাতিল করা হয়েছে', 'error');
          return;
        }
        setTransactions(prev => prev.filter(t => t.id !== id));
        showToast("লেনদেন মোছা হয়েছে");
      }
    });
  };

  const generateSummary = () => {
    if (!activeCustomer) return;
    const latest = activeTransactions[0];
    const latestText = latest
      ? `সর্বশেষ লেনদেন: ${formatDate(latest.date)} — ${latest.type === 'due' ? 'বাকি' : 'জমা'} ${formatCurrency(latest.amount)}।`
      : 'এখনো কোনো লেনদেন নেই।';
    const balanceText = activeCustomer.balance > 0
      ? `বর্তমানে কাস্টমারের কাছে ${formatCurrency(activeCustomer.balance)} পাওনা।`
      : activeCustomer.balance < 0
        ? `কাস্টমারের ${formatCurrency(Math.abs(activeCustomer.balance))} অগ্রিম জমা আছে।`
        : 'বর্তমান ব্যালেন্স শূন্য।';
    setAiSummary(
      `${activeCustomer.name}: মোট বাকি ${formatCurrency(activeCustomer.totalDue)}, মোট জমা ${formatCurrency(activeCustomer.totalPayment)}, মোট লেনদেন ${activeTransactions.length}টি। ${balanceText} ${latestText}`
    );
  };

  const handleCopySummary = async () => {
    if (!aiSummary) return;
    try {
      await navigator.clipboard.writeText(aiSummary);
      showToast("সারাংশ কপি করা হয়েছে");
    } catch (error) {
      showToast("কপি করা যায়নি। ব্রাউজারের অনুমতি পরীক্ষা করুন।", "error");
    }
  };

  const handleVoiceInput = () => {
    showToast("কণ্ঠভিত্তিক হিসাব সার্ভার সংযুক্ত হওয়ার পর চালু হবে।", "error");
  };

  const getCurrentDateTimeLocal = () => {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    return now.toISOString().slice(0, 16);
  };

  const handleDownloadPDF = () => {
    if (!activeCustomer) return;
    window.print();
  };

  const handleSharePDF = async () => {
    if (!activeCustomer || !pdfCaptureRef.current) return;
    setIsSharing(true);
    try {
      const canvas = await html2canvas(pdfCaptureRef.current, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff'
      });
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'px',
        format: [canvas.width / 2, canvas.height / 2]
      });
      pdf.addImage(imgData, 'PNG', 0, 0, canvas.width / 2, canvas.height / 2);
      const pdfBlob = pdf.output('blob');
      const fileName = `${activeCustomer.name}_report_${new Date().toLocaleDateString()}.pdf`;
      const file = new File([pdfBlob], fileName, { type: 'application/pdf' });
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `${activeCustomer.name} - এর রিপোর্ট`,
          text: `${businessProfile.shopName} হতে রিপোর্ট পাঠানো হয়েছে।`,
        });
      } else {
        const url = URL.createObjectURL(pdfBlob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        // Revoke only after the browser has had time to start the download.
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast("শেয়ারিং নেই, ডাউনলোড করা হয়েছে");
      }
    } catch (error) {
      console.error('PDF Sharing failed:', error);
      showToast("রিপোর্ট তৈরিতে সমস্যা হয়েছে", "error");
    } finally {
      setIsSharing(false);
    }
  };

  const handleBackup = () => {
    const data = { 
      customers, 
      transactions, 
      securityPin, 
      businessProfile, 
      backupDate: new Date().toISOString(),
      version: APP_VERSION 
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `amar_khata_backup_${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    // Give the browser time to start reading the Blob before releasing its URL.
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("ব্যাকআপ ডাউনলোড শুরু হয়েছে");
  };

  const handleRestoreClick = () => {
    setPinModal({ isOpen: true, title: "ডাটা রিস্টোর করতে পিন দিন", onConfirm: () => fileInputRef.current?.click() });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = JSON.parse(event.target?.result as string);
        const customerIds = new Set<string>();
        const validCustomerShape = Array.isArray(data.customers) && data.customers.every((c: any) => {
          if (!c || typeof c.id !== 'string' || !c.id || typeof c.name !== 'string' ||
              !c.name.trim() || typeof c.phone !== 'string' ||
              !Number.isFinite(Number(c.openingBalance)) || Number(c.openingBalance) < 0 ||
              customerIds.has(c.id)) return false;
          customerIds.add(c.id);
          return true;
        });
        const transactionIds = new Set<string>();
        const validTransactionShape = Array.isArray(data.transactions) && data.transactions.every((t: any) => {
          if (!t || typeof t.id !== 'string' || !t.id || transactionIds.has(t.id) ||
              !customerIds.has(t.customerId) ||
              (t.type !== 'due' && t.type !== 'payment') ||
              !Number.isFinite(Number(t.amount)) || Number(t.amount) <= 0 ||
              typeof t.date !== 'string' || !Number.isFinite(Date.parse(t.date)) ||
              typeof t.description !== 'string') return false;
          transactionIds.add(t.id);
          return true;
        });
        const validProfile = data.businessProfile === undefined ||
          (!!data.businessProfile && typeof data.businessProfile === 'object' &&
            !Array.isArray(data.businessProfile) &&
            ['shopName', 'ownerName', 'phone', 'address'].every(
              key => data.businessProfile[key] === undefined || typeof data.businessProfile[key] === 'string'
            ));
        const validPin = data.securityPin === undefined ||
          (typeof data.securityPin === 'string' && data.securityPin.length === 4);
        const validCustomers = validCustomerShape;
        const validTransactions = validTransactionShape;
        if (!validCustomers || !validTransactions || !validProfile || !validPin) {
          showToast('ব্যাকআপ ফাইলের তথ্য সঠিক নয় বা অসম্পূর্ণ', 'error');
          return;
        }
        if (confirm('রিস্টোর করলে বর্তমান সব তথ্য বদলে যাবে। আগে বর্তমান ডাটার একটি নিরাপত্তা কপি রাখা হবে। চালিয়ে যাবেন?')) {
          try {
            localStorage.setItem('khata_pre_restore_backup', JSON.stringify({
              customers, transactions, securityPin, businessProfile,
              backupDate: new Date().toISOString(), reason: 'before-restore'
            }));
          } catch (backupError) {
            showToast('বর্তমান ডাটার নিরাপত্তা কপি তৈরি হয়নি। রিস্টোর বাতিল করা হয়েছে।', 'error');
            return;
          }
          setCustomers(data.customers);
          setTransactions(data.transactions);
          if (typeof data.securityPin === 'string') setSecurityPin(data.securityPin);
          if (data.businessProfile) {
            setBusinessProfile(prev => ({ ...prev, ...data.businessProfile }));
          }
          showToast('ডাটা রিস্টোর সফল হয়েছে!');
          setView('list');
        }
      } catch (err) { showToast('ফাইলটি পড়া সম্ভব হয়নি।', 'error'); }
    };
    reader.onerror = () => {
      showToast('ব্যাকআপ ফাইলটি পড়তে সমস্যা হয়েছে।', 'error');
      e.target.value = '';
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const ReportTemplate = ({ customer }: { customer: CustomerSummary }) => {
    const cTransactions = transactions.filter(t => t.customerId === customer.id).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    let runningBal = Number(customer.openingBalance) || 0;
    return (
      <div className="p-10 bg-white text-black font-sans leading-relaxed">
        <div className="text-center mb-8 border-b-2 border-blue-600 pb-6">
          <h1 className="text-4xl font-bold uppercase text-blue-800">{businessProfile.shopName}</h1>
          <div className="mt-2 text-gray-600">
            {businessProfile.ownerName && <p className="text-lg">স্বত্বাধিকারী: {businessProfile.ownerName}</p>}
            {businessProfile.address && <p>{businessProfile.address}</p>}
            {businessProfile.phone && <p>মোবাইল: {businessProfile.phone}</p>}
          </div>
        </div>
        <div className="flex justify-between items-end mb-8 bg-gray-50 p-4 rounded-xl">
          <div>
            <h2 className="text-2xl font-bold text-gray-800">কাস্টমার লেনদেন রিপোর্ট</h2>
            <div className="mt-2 text-lg">
              <p>নাম: <span className="font-bold">{customer.name}</span></p>
              <p>মোবাইল: {customer.phone}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-sm text-gray-500">তারিখ:</p>
            <p className="font-bold">{new Date().toLocaleDateString('bn-BD')}</p>
          </div>
        </div>
        <table className="w-full border-collapse mb-10 text-sm">
          <thead>
            <tr className="bg-blue-700 text-white">
              <th className="border border-blue-800 p-3 text-left">তারিখ</th>
              <th className="border border-blue-800 p-3 text-left">বিবরণ</th>
              <th className="border border-blue-800 p-3 text-right">বাকি (+)</th>
              <th className="border border-blue-800 p-3 text-right">জমা (-)</th>
              <th className="border border-blue-800 p-3 text-right">ব্যালেন্স</th>
            </tr>
          </thead>
          <tbody>
            {(Number(customer.openingBalance) || 0) !== 0 && (
              <tr className="bg-gray-50">
                <td className="border p-3">-</td>
                <td className="border p-3 italic">প্রারম্ভিক ব্যালেন্স</td>
                <td className="border p-3 text-right text-red-600 font-bold">{customer.openingBalance}</td>
                <td className="border p-3 text-right">0</td>
                <td className="border p-3 text-right font-bold">{customer.openingBalance}</td>
              </tr>
            )}
            {cTransactions.map((t) => {
              runningBal += (t.type === 'due' ? t.amount : -t.amount);
              return (
                <tr key={t.id}>
                  <td className="border p-3">{new Date(t.date).toLocaleDateString('bn-BD')}</td>
                  <td className="border p-3">{t.description || (t.type === 'due' ? 'বাকি' : 'জমা')}</td>
                  <td className="border p-3 text-right text-red-600">{t.type === 'due' ? t.amount : 0}</td>
                  <td className="border p-3 text-right text-green-600">{t.type === 'payment' ? t.amount : 0}</td>
                  <td className="border p-3 text-right font-bold">{runningBal}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="flex justify-end mb-20">
          <div className="w-72 bg-gray-50 rounded-2xl p-6 space-y-3 border shadow-sm">
            <div className="flex justify-between items-center pb-2 border-b">
              <span className="text-gray-600">মোট বাকি:</span>
              <span className="font-bold text-red-600">৳{customer.totalDue}</span>
            </div>
            <div className="flex justify-between items-center pb-2 border-b">
              <span className="text-gray-600">মোট জমা:</span>
              <span className="font-bold text-green-600">৳{customer.totalPayment}</span>
            </div>
            <div className="flex justify-between items-center pt-2 text-xl font-bold">
              <span>ব্যালেন্স:</span>
              <span className={customer.balance > 0 ? 'text-red-700' : 'text-green-700'}>৳{Math.abs(customer.balance)}</span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-md mx-auto min-h-screen bg-gray-50 flex flex-col relative overflow-x-hidden border-x shadow-2xl">
      
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      {/* Hidden PDF/Print Area */}
      <div id="pdf-capture-area" ref={pdfCaptureRef} className="no-print invisible fixed -left-[9999px]">
        {activeCustomer && <ReportTemplate customer={activeCustomer} />}
      </div>
      {(activeCustomer || view === 'reports') && (
        <div className="print-only p-8 bg-white text-black min-h-screen">
          {activeCustomer
            ? <ReportTemplate customer={activeCustomer} />
            : customerSummaries.map(customer => <ReportTemplate key={customer.id} customer={customer} />)}
        </div>
      )}

      {/* App Body */}
      <div className={`flex flex-col flex-1 no-print ${isSharing ? 'pointer-events-none grayscale opacity-50' : ''}`}>
        
        {/* Persistent Header */}
        <header className="bg-blue-700 text-white p-5 sticky top-0 z-[100] shadow-lg flex justify-between items-center rounded-b-[2rem]">
          <div className="flex flex-col">
            <h1 className="text-lg font-black tracking-tight truncate max-w-[200px]">{businessProfile.shopName}</h1>
            <span className="text-[10px] opacity-60 font-bold uppercase tracking-widest">ডিজিটাল খাতা</span>
          </div>
          <div className="flex items-center gap-1">
            {view !== 'list' && (
              <button onClick={() => setView('list')} className="p-2.5 bg-white/10 hover:bg-white/20 rounded-2xl transition-all">
                <Home size={22} />
              </button>
            )}
            <button onClick={() => setView('settings')} className="p-2.5 bg-white/10 hover:bg-white/20 rounded-2xl transition-all ml-1">
              <Settings size={22} />
            </button>
          </div>
        </header>

        {/* Views */}
        <main className="flex-1 overflow-y-auto pb-32">
          {view === 'list' && (
            <div className="p-4 space-y-5 animate-fadeIn">
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-white p-5 rounded-[2.5rem] shadow-sm border border-gray-100 flex flex-col justify-center">
                  <p className="text-[10px] text-gray-400 font-black uppercase mb-1">মোট পাওনা</p>
                  <p className="text-xl font-black text-red-600">{formatCurrency(customerSummaries.reduce((acc, c) => acc + (c.balance > 0 ? c.balance : 0), 0))}</p>
                </div>
                <div className="bg-white p-5 rounded-[2.5rem] shadow-sm border border-gray-100 flex flex-col justify-center">
                  <p className="text-[10px] text-gray-400 font-black uppercase mb-1">কাস্টমার</p>
                  <p className="text-xl font-black text-blue-700">{customers.length} জন</p>
                </div>
              </div>
              <div className="relative group">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-500 transition-colors" size={22} />
                <input 
                  type="text" 
                  placeholder="নাম বা মোবাইল দিয়ে খুঁজুন..." 
                  className="w-full pl-12 pr-6 py-5 rounded-[2.5rem] bg-white shadow-sm border-none focus:ring-4 focus:ring-blue-100 transition-all outline-none text-lg font-medium"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
              <div className="space-y-3">
                {filteredCustomers.length === 0 ? (
                  <div className="text-center py-24 flex flex-col items-center gap-4 grayscale opacity-30">
                    <Users size={64} />
                    <p className="font-bold text-gray-500">কোন কাস্টমার নেই। নতুন যোগ করুন!</p>
                  </div>
                ) : (
                  filteredCustomers.map(customer => (
                    <div 
                      key={customer.id} 
                      onClick={() => { setSelectedCustomerId(customer.id); setView('detail'); }}
                      className="bg-white p-5 rounded-[2rem] shadow-sm flex justify-between items-center active:scale-[0.98] transition-all cursor-pointer border border-transparent hover:border-blue-100"
                    >
                      <div className="flex items-center space-x-4">
                        <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-[1.2rem] flex items-center justify-center font-black text-xl shadow-inner border border-blue-100">{customer.name.charAt(0)}</div>
                        <div>
                          <h3 className="font-black text-gray-800 text-base">{customer.name}</h3>
                          <p className="text-xs text-gray-400 font-medium">{customer.phone}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className={`font-black text-lg ${customer.balance > 0 ? 'text-red-600' : 'text-green-600'}`}>৳{Math.abs(customer.balance)}</p>
                        <p className={`text-[10px] font-black uppercase tracking-tighter ${customer.balance >= 0 ? 'text-red-400' : 'text-green-400'}`}>
                          {customer.balance >= 0 ? 'পাবেন (Due)' : 'দিতে হবে'}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {view === 'detail' && activeCustomer && (
            <div className="flex flex-col animate-fadeIn min-h-full">
              <div className="bg-white p-6 rounded-b-[3rem] sticky top-0 z-40 shadow-xl border-b border-gray-100">
                <div className="flex justify-between items-start mb-6">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-2xl font-black text-gray-800 truncate">{activeCustomer.name}</h2>
                    <p className="text-sm text-gray-500 font-bold flex items-center mt-1"><Phone size={14} className="mr-1.5 text-blue-600"/> {activeCustomer.phone}</p>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={handleSharePDF} disabled={isSharing} className="p-3 text-green-600 bg-green-50 hover:bg-green-100 rounded-2xl transition-all"><Share2 size={20} /></button>
                    <button onClick={handleDownloadPDF} className="p-3 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-2xl transition-all"><Printer size={20} /></button>
                    <button onClick={() => handleSecureDeleteCustomer(activeCustomer.id)} className="p-3 text-red-500 bg-red-50 hover:bg-red-100 rounded-2xl transition-all"><Trash2 size={20} /></button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-red-50/50 p-3 rounded-2xl text-center border border-red-100">
                    <p className="text-[10px] text-red-400 font-black uppercase mb-1">বাকি (+)</p>
                    <p className="text-base font-black text-red-600">৳{activeCustomer.totalDue}</p>
                  </div>
                  <div className="bg-green-50/50 p-3 rounded-2xl text-center border border-green-100">
                    <p className="text-[10px] text-green-400 font-black uppercase mb-1">জমা (-)</p>
                    <p className="text-base font-black text-green-600">৳{activeCustomer.totalPayment}</p>
                  </div>
                  <div className="bg-blue-600 p-3 rounded-2xl text-center text-white shadow-blue-200 shadow-lg">
                    <p className="text-[10px] opacity-80 font-black uppercase mb-1">ব্যালেন্স</p>
                    <p className="text-base font-black">৳{activeCustomer.balance}</p>
                  </div>
                </div>
              </div>

              {/* AI Section */}
              <div className="mx-4 mt-4 p-4 bg-amber-50 rounded-3xl border border-amber-100 flex flex-col gap-3 shadow-sm">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 bg-amber-200 rounded-full flex items-center justify-center">
                      <FileText className="text-amber-700" size={16} />
                    </div>
                    <span className="text-xs font-black text-amber-800 uppercase tracking-wider">লেনদেনের সারাংশ</span>
                  </div>
                  {aiSummary && (
                    <button onClick={handleCopySummary} className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-amber-200 rounded-full text-[10px] font-bold text-amber-800 hover:bg-amber-100 transition-all">
                      <Copy size={12} /> কপি করুন
                    </button>
                  )}
                </div>
                <div className="text-sm text-amber-900 leading-relaxed font-medium min-h-[40px]">
                  {aiSummary ? `"${aiSummary}"` : "এই কাস্টমারের বাকি, জমা, বর্তমান ব্যালেন্স ও সর্বশেষ লেনদেনের সারাংশ দেখুন।"}
                </div>
                <button onClick={generateSummary} className="w-full py-3 bg-amber-600 text-white rounded-2xl font-black text-sm shadow-md shadow-amber-200 active:scale-95 transition-all">
                  সারাংশ তৈরি করুন
                </button>
              </div>

              {/* Transaction List Header */}
              <div className="px-6 py-4 flex justify-between text-[10px] font-black text-gray-400 uppercase tracking-widest mt-4">
                <span className="flex-1">বিবরণ / তারিখ</span>
                <div className="flex space-x-2 sm:space-x-4">
                  <span className="w-16 sm:w-20 text-right">বাকি (+)</span>
                  <span className="w-16 sm:w-20 text-right">জমা (-)</span>
                </div>
              </div>

              <div className="bg-white flex-1 min-h-[400px]">
                {(Number(activeCustomer.openingBalance) || 0) !== 0 && (
                  <div className="px-6 py-4 border-b flex justify-between bg-gray-50/50 italic text-sm text-gray-500">
                    <span className="font-bold uppercase tracking-tighter">প্রারম্ভিক ব্যালেন্স</span>
                    <span className="text-red-600 font-black">৳{activeCustomer.openingBalance}</span>
                  </div>
                )}
                {activeTransactions.map(t => (
                  <TransactionRow key={t.id} transaction={t} onDelete={handleSecureDeleteTransaction} />
                ))}
                {activeTransactions.length === 0 && (
                  <div className="p-20 text-center flex flex-col items-center gap-3 opacity-20 grayscale">
                    <Database size={48} />
                    <p className="font-black text-gray-800">কোন লেনদেন নেই</p>
                  </div>
                )}
              </div>

              {/* Sticky Transaction Action Bar */}
              <div className="fixed bottom-0 left-0 right-0 p-5 bg-white/90 backdrop-blur-xl border-t border-gray-100 shadow-[0_-10px_40px_rgba(0,0,0,0.05)] z-[80] max-w-md mx-auto no-print rounded-t-[3rem]">
                <div className="flex gap-3 h-16">
                  <button 
                    onClick={() => { transactionSubmitLock.current = false; setShowTransactionModal('due'); }}
                    className="flex-1 bg-red-600 text-white rounded-[1.8rem] font-black flex items-center justify-center gap-2 active:scale-95 transition-all shadow-xl shadow-red-100 text-lg"
                  >
                    <ArrowUpCircle size={24} />
                    <span>বাকি (Due)</span>
                  </button>
                  <button 
                    onClick={() => { transactionSubmitLock.current = false; setShowTransactionModal('payment'); }}
                    className="flex-1 bg-green-600 text-white rounded-[1.8rem] font-black flex items-center justify-center gap-2 active:scale-95 transition-all shadow-xl shadow-green-100 text-lg"
                  >
                    <ArrowDownCircle size={24} />
                    <span>জমা (Pay)</span>
                  </button>
                  <button 
                    onClick={handleVoiceInput}
                    disabled={isVoiceLoading}
                    className={`p-5 rounded-2xl shadow-xl transition-all active:scale-95 ${isVoiceLoading ? 'bg-orange-500 animate-pulse' : 'bg-blue-600 shadow-blue-100'} text-white shrink-0`}
                  >
                    <Mic size={24} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {view === 'add-customer' && (
            <div className="p-6 animate-fadeIn">
              <div className="bg-white p-8 rounded-[3rem] shadow-xl space-y-6 border border-gray-100">
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-12 h-12 bg-blue-100 rounded-2xl flex items-center justify-center text-blue-600">
                    <Users size={28} />
                  </div>
                  <h2 className="text-2xl font-black text-gray-800">নতুন কাস্টমার</h2>
                </div>
                <form onSubmit={(e: any) => {
                  e.preventDefault();
                  addCustomer(e.target.name.value, e.target.phone.value, Number(e.target.opening.value) || 0);
                }} className="space-y-5">
                  <div className="space-y-1">
                    <p className="text-[10px] font-black text-gray-400 uppercase ml-2 mb-1">নাম</p>
                    <input name="name" required className="w-full p-5 bg-gray-50 rounded-2xl border-none outline-none focus:ring-4 focus:ring-blue-100 transition-all font-bold text-lg" placeholder="উদা: রহিম উদ্দিন" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-[10px] font-black text-gray-400 uppercase ml-2 mb-1">মোবাইল</p>
                    <input name="phone" required type="tel" className="w-full p-5 bg-gray-50 rounded-2xl border-none outline-none focus:ring-4 focus:ring-blue-100 transition-all font-bold text-lg" placeholder="উদা: ০১৮..." />
                  </div>
                  <div className="space-y-1">
                    <p className="text-[10px] font-black text-gray-400 uppercase ml-2 mb-1">শুরুর বাকি (ঐচ্ছিক)</p>
                    <input name="opening" type="number" className="w-full p-5 bg-gray-50 rounded-2xl border-none outline-none focus:ring-4 focus:ring-blue-100 transition-all font-bold text-lg" placeholder="৳ ০.০০" />
                  </div>
                  <div className="flex gap-3 pt-6">
                    <button type="button" onClick={() => setView('list')} className="flex-1 py-5 bg-gray-100 rounded-3xl font-black text-gray-600 active:scale-95 transition-all">বাতিল</button>
                    <button type="submit" className="flex-1 py-5 bg-blue-600 text-white rounded-3xl font-black shadow-xl shadow-blue-100 active:scale-95 transition-all text-lg">সংরক্ষণ</button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {view === 'shop' && <ShopManagement />}

          {view === 'reports' && (
            <div className="p-6 space-y-6 animate-fadeIn">
              <h2 className="text-2xl font-black text-gray-800 flex items-center gap-2">
                <FileText className="text-blue-600" /> রিপোর্টসমূহ
              </h2>
              <div className="bg-white p-8 rounded-[3rem] shadow-xl border-l-[10px] border-blue-600 space-y-6">
                <p className="text-[10px] text-gray-400 font-black uppercase tracking-widest">দোকানের বর্তমান অবস্থা</p>
                <div className="space-y-4">
                  <div className="flex justify-between items-center bg-gray-50 p-4 rounded-2xl">
                    <span className="text-gray-500 font-bold">মোট কাস্টমার:</span> 
                    <span className="font-black text-lg text-blue-700">{customers.length} জন</span>
                  </div>
                  <div className="flex justify-between items-center bg-red-50 p-4 rounded-2xl">
                    <span className="text-red-800 font-bold">মোট পাওনা (Due):</span> 
                    <span className="font-black text-xl text-red-600">{formatCurrency(customerSummaries.reduce((acc, c) => acc + (c.balance > 0 ? c.balance : 0), 0))}</span>
                  </div>
                  <div className="flex justify-between items-center bg-green-50 p-4 rounded-2xl">
                    <span className="text-green-800 font-bold">অতিরিক্ত জমা:</span> 
                    <span className="font-black text-xl text-green-600">{formatCurrency(customerSummaries.reduce((acc, c) => acc + (c.balance < 0 ? Math.abs(c.balance) : 0), 0))}</span>
                  </div>
                </div>
                <button onClick={() => window.print()} className="w-full mt-4 py-5 bg-blue-700 text-white rounded-[2rem] font-black flex items-center justify-center gap-3 shadow-2xl shadow-blue-100 active:scale-95 transition-all text-lg">
                  <Printer size={24}/> সম্পূর্ণ খাতা প্রিন্ট
                </button>
              </div>
            </div>
          )}

          {view === 'settings' && (
            <div className="p-6 space-y-6 animate-fadeIn">
              <h2 className="text-2xl font-black text-gray-800 flex items-center gap-2">
                <Settings className="text-blue-600" /> সেটিংস
              </h2>
              
              <div className="bg-white p-8 rounded-[3rem] shadow-xl space-y-6 border border-gray-100">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600">
                    <Store size={20}/>
                  </div>
                  <h3 className="font-black text-gray-800">দোকান প্রোফাইল</h3>
                </div>
                <form onSubmit={(e: any) => {
                  e.preventDefault();
                  setBusinessProfile({ 
                    shopName: e.target.shopName.value, 
                    ownerName: e.target.ownerName.value, 
                    phone: e.target.phone.value, 
                    address: e.target.address.value 
                  });
                  showToast('প্রোফাইল আপডেট করা হয়েছে!');
                }} className="space-y-4">
                  <input name="shopName" defaultValue={businessProfile.shopName} className="w-full p-4 bg-gray-50 rounded-2xl font-bold" placeholder="দোকানের নাম" />
                  <input name="ownerName" defaultValue={businessProfile.ownerName} className="w-full p-4 bg-gray-50 rounded-2xl font-bold" placeholder="মালিকের নাম" />
                  <input name="phone" defaultValue={businessProfile.phone} className="w-full p-4 bg-gray-50 rounded-2xl font-bold" placeholder="মোবাইল" />
                  <input name="address" defaultValue={businessProfile.address} className="w-full p-4 bg-gray-50 rounded-2xl font-bold" placeholder="ঠিকানা" />
                  <button type="submit" className="w-full py-4 bg-blue-700 text-white rounded-[1.5rem] font-black shadow-lg active:scale-95 transition-all">সংরক্ষণ করুন</button>
                </form>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <button onClick={handleBackup} className="bg-white p-8 rounded-[2.5rem] shadow-xl text-blue-600 font-black flex flex-col items-center gap-3 active:scale-95 transition-all border border-blue-50">
                  <Download size={32}/> ব্যাকআপ
                </button>
                <button onClick={handleRestoreClick} className="bg-white p-8 rounded-[2.5rem] shadow-xl text-orange-600 font-black flex flex-col items-center gap-3 active:scale-95 transition-all border border-orange-50">
                  <Upload size={32}/> রিস্টোর
                </button>
                <input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" accept=".json" />
              </div>

              <div className="bg-blue-50 p-6 rounded-[2rem] text-center border border-blue-100">
                <div className="flex items-center justify-center gap-2 text-blue-800 font-black text-sm mb-1">
                  <Database size={16} /> তথ্য এই ডিভাইসে সংরক্ষিত
                </div>
                <p className="text-xs text-blue-700 mb-2">ক্লাউড সিঙ্ক চালু নেই। নিয়মিত ব্যাকআপ ডাউনলোড করে রাখুন।</p>
                <p className="text-[10px] text-blue-400 font-bold tracking-widest uppercase">ভার্সন {APP_VERSION}</p>
              </div>
            </div>
          )}
        </main>

        {/* List View Floating Add Button */}
        {view === 'list' && (
          <button 
            onClick={() => setView('add-customer')} 
            className="fixed bottom-28 right-8 bg-blue-600 text-white w-20 h-20 rounded-[2.5rem] shadow-[0_20px_40px_rgba(37,99,235,0.3)] z-[90] active:scale-90 border-4 border-white flex items-center justify-center transition-all no-print"
          >
            <Plus size={40} />
          </button>
        )}

        {/* PIN Verification Modal */}
        <PinModal isOpen={pinModal.isOpen} onClose={() => setPinModal({ ...pinModal, isOpen: false })} onSuccess={pinModal.onConfirm} savedPin={securityPin} title={pinModal.title} />

        {/* Transaction Entry Modal */}
        {showTransactionModal && (
          <div className="fixed inset-0 bg-black/60 z-[200] flex items-end animate-fadeIn no-print backdrop-blur-sm">
            <div className="bg-white w-full max-w-md mx-auto rounded-t-[4rem] p-8 shadow-2xl">
              <div className="flex justify-between items-center mb-8">
                <h3 className={`text-2xl font-black ${showTransactionModal === 'due' ? 'text-red-600' : 'text-green-600'}`}>
                  {showTransactionModal === 'due' ? 'বাকি যোগ করুন' : 'জমা যোগ করুন'}
                </h3>
                <button onClick={() => { transactionSubmitLock.current = false; setShowTransactionModal(null); }} className="p-3 bg-gray-100 rounded-2xl"><X size={28} /></button>
              </div>
              <form onSubmit={(e: any) => {
                e.preventDefault();
                addTransaction(showTransactionModal!, Number(e.target.amount.value), e.target.description.value, e.target.date.value);
              }} className="space-y-6">
                <div className="text-center">
                  <p className="text-[10px] text-gray-400 font-black mb-1 uppercase tracking-widest">টাকার পরিমাণ</p>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-3xl font-black text-gray-300">৳</span>
                    <input name="amount" required autoFocus type="number" className="w-full text-6xl font-black p-6 text-center outline-none bg-transparent border-b-4 border-gray-100 focus:border-blue-500 transition-colors" placeholder="০" />
                  </div>
                </div>
                <div className="space-y-1">
                  <p className="text-[10px] font-black text-gray-400 uppercase ml-2 mb-1 tracking-widest">বিবরণ</p>
                  <input name="description" className="w-full p-5 bg-gray-50 rounded-3xl outline-none focus:ring-4 focus:ring-blue-100 transition-all font-bold text-lg" placeholder="উদা: ডাল ও চিনি" />
                </div>
                <div className="space-y-1">
                  <p className="text-[10px] font-black text-gray-400 uppercase ml-2 mb-1 tracking-widest">তারিখ ও সময়</p>
                  <input name="date" type="datetime-local" defaultValue={getCurrentDateTimeLocal()} className="w-full p-5 bg-gray-50 rounded-3xl outline-none focus:ring-4 focus:ring-blue-100 transition-all font-bold" />
                </div>
                <button type="submit" className={`w-full py-6 rounded-[2.5rem] text-white font-black text-2xl shadow-2xl transition-transform active:scale-95 mt-4 ${showTransactionModal === 'due' ? 'bg-red-600 shadow-red-100' : 'bg-green-600 shadow-green-100'}`}>
                   সংরক্ষণ করুন
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Global Nav for non-detail views */}
        {view !== 'detail' && (
          <footer className="bg-white/80 backdrop-blur-xl border-t border-gray-100 p-3 pb-6 flex justify-around items-center fixed bottom-0 left-0 right-0 max-w-md mx-auto z-[95] no-print shadow-[0_-10px_40px_rgba(0,0,0,0.05)] rounded-t-[2.5rem]">
            <button onClick={() => setView('list')} className={`flex flex-col items-center p-3 rounded-[1.5rem] transition-all ${view === 'list' ? 'text-blue-600 bg-blue-50 shadow-inner' : 'text-gray-400'}`}>
              <Users size={24} /><span className="text-[10px] font-black mt-1 uppercase tracking-tighter">কাস্টমার</span>
            </button>
            <button onClick={() => setView('shop')} className={`flex flex-col items-center p-3 rounded-[1.5rem] transition-all ${view === 'shop' ? 'text-blue-600 bg-blue-50 shadow-inner' : 'text-gray-400'}`}>
              <Store size={24} /><span className="text-[10px] font-black mt-1 uppercase tracking-tighter">দোকান</span>
            </button>
            <button onClick={() => setView('reports')} className={`flex flex-col items-center p-3 rounded-[1.5rem] transition-all ${view === 'reports' ? 'text-blue-600 bg-blue-50 shadow-inner' : 'text-gray-400'}`}>
              <FileText size={24} /><span className="text-[10px] font-black mt-1 uppercase tracking-tighter">রিপোর্ট</span>
            </button>
            <button onClick={() => setView('settings')} className={`flex flex-col items-center p-3 rounded-[1.5rem] transition-all ${view === 'settings' ? 'text-blue-600 bg-blue-50 shadow-inner' : 'text-gray-400'}`}>
              <Settings size={24} /><span className="text-[10px] font-black mt-1 uppercase tracking-tighter">সেটিংস</span>
            </button>
          </footer>
        )}
      </div>
    </div>
  );
};

const App: React.FC = () => <CloudAuthGate><LocalApp /></CloudAuthGate>;

export default App;
