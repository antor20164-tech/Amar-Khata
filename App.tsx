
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
  Calendar,
  Lock,
  Settings,
  ShieldCheck,
  Download,
  Upload,
  Database,
  Store,
  Printer,
  Share2
} from 'lucide-react';
import { Customer, Transaction, CustomerSummary, BusinessProfile } from './types';
import { formatCurrency, formatDate, generateId } from './utils/formatters';
import { parseVoiceInput, getCustomerSummaryAI } from './services/geminiService';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

// UI Components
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

// Pin Modal Component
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
      <div className={`bg-white w-full max-w-xs rounded-3xl p-6 text-center shadow-2xl transition-transform ${error ? 'animate-bounce' : ''}`}>
        <div className="flex justify-end -mt-2 -mr-2">
          <button onClick={onClose} className="p-2 text-gray-400"><X size={20} /></button>
        </div>
        <Lock className="mx-auto text-blue-600 mb-4" size={40} />
        <h3 className="text-lg font-bold text-gray-800 mb-2">{title}</h3>
        
        <div className="flex justify-center space-x-4 my-6">
          {[0, 1, 2, 3].map(i => (
            <div 
              key={i} 
              className={`w-4 h-4 rounded-full border-2 border-blue-600 transition-all ${pin.length > i ? 'bg-blue-600 scale-125' : 'bg-transparent'}`}
            />
          ))}
        </div>

        {error && <p className="text-red-500 text-sm font-bold mb-4">পিন সঠিক নয়!</p>}

        <div className="grid grid-cols-3 gap-4 mt-4">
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

const App: React.FC = () => {
  // State
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [view, setView] = useState<'list' | 'detail' | 'add-customer' | 'settings' | 'reports'>('list');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [securityPin, setSecurityPin] = useState('1234');
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile>({
    shopName: 'আমার খাতা',
    ownerName: '',
    phone: '',
    address: ''
  });
  
  // Refs
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pdfCaptureRef = useRef<HTMLDivElement>(null);

  // Modals
  const [showTransactionModal, setShowTransactionModal] = useState<'due' | 'payment' | null>(null);
  const [isVoiceLoading, setIsVoiceLoading] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [pinModal, setPinModal] = useState<{ isOpen: boolean; onConfirm: () => void; title?: string }>({ 
    isOpen: false, 
    onConfirm: () => {} 
  });

  // Persistence
  useEffect(() => {
    const savedCustomers = localStorage.getItem('khata_customers');
    const savedTransactions = localStorage.getItem('khata_transactions');
    const savedPin = localStorage.getItem('khata_pin');
    const savedProfile = localStorage.getItem('khata_profile');
    
    if (savedCustomers) setCustomers(JSON.parse(savedCustomers));
    if (savedTransactions) setTransactions(JSON.parse(savedTransactions));
    if (savedPin) setSecurityPin(savedPin);
    if (savedProfile) setBusinessProfile(JSON.parse(savedProfile));
  }, []);

  useEffect(() => {
    localStorage.setItem('khata_customers', JSON.stringify(customers));
    localStorage.setItem('khata_transactions', JSON.stringify(transactions));
    localStorage.setItem('khata_pin', securityPin);
    localStorage.setItem('khata_profile', JSON.stringify(businessProfile));
  }, [customers, transactions, securityPin, businessProfile]);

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
    const newCustomer: Customer = {
      id: generateId(),
      name,
      phone,
      openingBalance,
      createdAt: new Date().toISOString(),
    };
    setCustomers([...customers, newCustomer]);
    setView('list');
  };

  const addTransaction = (type: 'due' | 'payment', amount: number, description: string, date: string) => {
    if (!selectedCustomerId) return;
    const newTransaction: Transaction = {
      id: generateId(),
      customerId: selectedCustomerId,
      type,
      amount,
      description,
      date: date || new Date().toISOString(),
    };
    setTransactions([...transactions, newTransaction]);
    setShowTransactionModal(null);
  };

  const handleSecureDeleteCustomer = (id: string) => {
    setPinModal({
      isOpen: true,
      title: "কাস্টমার মুছতে পিন দিন",
      onConfirm: () => {
        setCustomers(customers.filter(c => c.id !== id));
        setTransactions(transactions.filter(t => t.customerId !== id));
        setView('list');
      }
    });
  };

  const handleSecureDeleteTransaction = (id: string) => {
    setPinModal({
      isOpen: true,
      title: "লেনদেন মুছতে পিন দিন",
      onConfirm: () => {
        setTransactions(transactions.filter(t => t.id !== id));
      }
    });
  };

  const generateSummary = async () => {
    if (!activeCustomer) return;
    setAiSummary("অপেক্ষা করুন...");
    try {
      const summary = await getCustomerSummaryAI(activeCustomer.name, activeTransactions);
      setAiSummary(summary);
    } catch (err) {
      setAiSummary("তথ্য সংগ্রহ করা সম্ভব হয়নি।");
    }
  };

  const handleVoiceInput = () => {
    const recognition = new (window as any).webkitSpeechRecognition();
    recognition.lang = 'bn-BD';
    recognition.start();
    setIsVoiceLoading(true);

    recognition.onresult = async (event: any) => {
      const text = event.results[0][0].transcript;
      try {
        const result = await parseVoiceInput(text);
        if (result && selectedCustomerId) {
          addTransaction(result.type, result.amount, result.description + " (কণ্ঠ দ্বারা)", new Date().toISOString());
        }
      } catch (e) {
        alert("কণ্ঠ বুঝতে সমস্যা হয়েছে");
      } finally {
        setIsVoiceLoading(false);
      }
    };

    recognition.onerror = () => setIsVoiceLoading(false);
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
        link.click();
        alert('আপনার ব্রাউজারে শেয়ারিং সুবিধা নেই। ফাইলটি ডাউনলোড করা হয়েছে।');
      }
    } catch (error) {
      console.error('PDF Sharing failed:', error);
      alert('রিপোর্ট তৈরিতে সমস্যা হয়েছে।');
    } finally {
      setIsSharing(false);
    }
  };

  const handleBackup = () => {
    const data = { customers, transactions, securityPin, businessProfile, backupDate: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `amar_khata_backup_${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    URL.revokeObjectURL(url);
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
        if (data.customers && data.transactions) {
          if (confirm('রিস্টোর করলে বর্তমান সব তথ্য মুছে যাবে। আপনি কি নিশ্চিত?')) {
            setCustomers(data.customers);
            setTransactions(data.transactions);
            if (data.securityPin) setSecurityPin(data.securityPin);
            if (data.businessProfile) setBusinessProfile(data.businessProfile);
            alert('ডাটা রিস্টোর সফল হয়েছে!');
            setView('list');
          }
        }
      } catch (err) { alert('ফাইলটি পড়া সম্ভব হয়নি।'); }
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
    <div className="max-w-md mx-auto min-h-screen bg-gray-100 flex flex-col relative overflow-x-hidden">
      
      {/* Hidden PDF/Print Area */}
      <div id="pdf-capture-area" ref={pdfCaptureRef} className="no-print invisible fixed -left-[9999px]">
        {activeCustomer && <ReportTemplate customer={activeCustomer} />}
      </div>
      {activeCustomer && (
        <div className="print-only p-8 bg-white text-black min-h-screen">
          <ReportTemplate customer={activeCustomer} />
        </div>
      )}

      {/* App Body */}
      <div className={`flex flex-col flex-1 no-print ${isSharing ? 'pointer-events-none grayscale opacity-50' : ''}`}>
        
        {/* Persistent Header */}
        <header className="bg-blue-700 text-white p-4 sticky top-0 z-[100] shadow-md flex justify-between items-center">
          <h1 className="text-lg font-bold truncate max-w-[200px]">{businessProfile.shopName}</h1>
          <div className="flex items-center gap-1">
            {view !== 'list' && (
              <button onClick={() => setView('list')} className="p-2 hover:bg-blue-600 rounded-full transition-colors">
                <Home size={22} />
              </button>
            )}
            <button onClick={() => setView('settings')} className="p-2 hover:bg-blue-600 rounded-full transition-colors">
              <Settings size={22} />
            </button>
          </div>
        </header>

        {/* Views */}
        <main className="flex-1 overflow-y-auto pb-32">
          {view === 'list' && (
            <div className="p-4 space-y-4 animate-fadeIn">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-white p-4 rounded-2xl shadow-sm border-b-4 border-red-500">
                  <p className="text-[10px] text-gray-400 font-bold uppercase mb-1">মোট পাওনা</p>
                  <p className="text-lg font-bold text-red-600">{formatCurrency(customerSummaries.reduce((acc, c) => acc + (c.balance > 0 ? c.balance : 0), 0))}</p>
                </div>
                <div className="bg-white p-4 rounded-2xl shadow-sm border-b-4 border-blue-500">
                  <p className="text-[10px] text-gray-400 font-bold uppercase mb-1">কাস্টমার</p>
                  <p className="text-lg font-bold text-blue-700">{customers.length}</p>
                </div>
              </div>
              <div className="relative group">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-500 transition-colors" size={20} />
                <input 
                  type="text" 
                  placeholder="নাম বা মোবাইল দিয়ে খুঁজুন..." 
                  className="w-full pl-10 pr-4 py-4 rounded-2xl bg-white shadow-sm border-none focus:ring-2 focus:ring-blue-500 transition-all outline-none"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                {filteredCustomers.length === 0 ? (
                  <div className="text-center py-20 text-gray-400">কোন কাস্টমার নেই।</div>
                ) : (
                  filteredCustomers.map(customer => (
                    <div 
                      key={customer.id} 
                      onClick={() => { setSelectedCustomerId(customer.id); setView('detail'); }}
                      className="bg-white p-4 rounded-2xl shadow-sm flex justify-between items-center active:bg-blue-50 transition-all cursor-pointer"
                    >
                      <div className="flex items-center space-x-3">
                        <div className="w-10 h-10 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center font-bold">{customer.name.charAt(0)}</div>
                        <div>
                          <h3 className="font-bold text-gray-800 text-sm">{customer.name}</h3>
                          <p className="text-[10px] text-gray-400">{customer.phone}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className={`font-bold ${customer.balance > 0 ? 'text-red-600' : 'text-green-600'}`}>৳{Math.abs(customer.balance)}</p>
                        <p className="text-[8px] text-gray-400 font-bold uppercase">{customer.balance >= 0 ? 'বাকি' : 'জমা'}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {view === 'detail' && activeCustomer && (
            <div className="flex flex-col animate-fadeIn min-h-full">
              <div className="bg-white p-4 border-b sticky top-0 z-40 shadow-sm">
                <div className="flex justify-between items-start mb-4">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-xl font-bold text-gray-800 truncate">{activeCustomer.name}</h2>
                    <p className="text-xs text-gray-500 flex items-center mt-1"><Phone size={12} className="mr-1"/> {activeCustomer.phone}</p>
                  </div>
                  <div className="flex gap-1">
                    <button onClick={handleSharePDF} disabled={isSharing} className="p-2 text-green-600 hover:bg-green-50 rounded-full transition-colors"><Share2 size={18} /></button>
                    <button onClick={handleDownloadPDF} className="p-2 text-blue-600 hover:bg-blue-50 rounded-full transition-colors"><Printer size={18} /></button>
                    <button onClick={() => handleSecureDeleteCustomer(activeCustomer.id)} className="p-2 text-red-500 hover:bg-red-50 rounded-full transition-colors"><Trash2 size={18} /></button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-gray-50 p-2 rounded-xl text-center">
                    <p className="text-[8px] text-gray-400 font-bold uppercase">বাকি (+)</p>
                    <p className="text-sm font-bold text-red-600">৳{activeCustomer.totalDue}</p>
                  </div>
                  <div className="bg-gray-50 p-2 rounded-xl text-center">
                    <p className="text-[8px] text-gray-400 font-bold uppercase">জমা (-)</p>
                    <p className="text-sm font-bold text-green-600">৳{activeCustomer.totalPayment}</p>
                  </div>
                  <div className="bg-blue-600 p-2 rounded-xl text-center text-white">
                    <p className="text-[8px] opacity-80 font-bold uppercase">ব্যালেন্স</p>
                    <p className="text-sm font-bold">৳{activeCustomer.balance}</p>
                  </div>
                </div>
              </div>

              {/* AI Section */}
              <div className="p-3 bg-yellow-50 border-b flex justify-between items-center text-xs">
                <div className="flex-1 mr-2 text-yellow-800 italic">
                  {aiSummary ? `"${aiSummary}"` : "স্মার্ট সারাংশ পেতে ডানদিকের বাটনটি চাপুন"}
                </div>
                <button onClick={generateSummary} className="px-3 py-1 bg-yellow-200 text-yellow-800 rounded-full font-bold shrink-0">তৈরি করুন</button>
              </div>

              {/* Transaction List Header */}
              <div className="bg-gray-200 px-4 py-2 flex justify-between text-[8px] font-bold text-gray-500 uppercase">
                <span className="flex-1">বিবরণ / তারিখ</span>
                <div className="flex space-x-2 sm:space-x-4">
                  <span className="w-16 sm:w-20 text-right">বাকি (+)</span>
                  <span className="w-16 sm:w-20 text-right">জমা (-)</span>
                </div>
              </div>

              <div className="bg-white flex-1 min-h-[400px]">
                {(Number(activeCustomer.openingBalance) || 0) !== 0 && (
                  <div className="p-4 border-b flex justify-between bg-gray-50/50 opacity-60 italic text-sm">
                    <span>প্রারম্ভিক ব্যালেন্স</span>
                    <span className="text-red-600 font-bold">৳{activeCustomer.openingBalance}</span>
                  </div>
                )}
                {activeTransactions.map(t => (
                  <TransactionRow key={t.id} transaction={t} onDelete={handleSecureDeleteTransaction} />
                ))}
                {activeTransactions.length === 0 && <div className="p-20 text-center text-gray-300">কোন লেনদেন নেই</div>}
              </div>

              {/* Sticky Transaction Action Bar */}
              <div className="fixed bottom-0 left-0 right-0 p-4 bg-white/95 backdrop-blur-sm border-t shadow-lg z-[80] max-w-md mx-auto no-print">
                <div className="flex gap-3 h-14">
                  <button 
                    onClick={() => setShowTransactionModal('due')}
                    className="flex-1 bg-red-600 text-white rounded-2xl font-bold flex items-center justify-center gap-2 active:scale-95 transition-all shadow-md"
                  >
                    <ArrowUpCircle size={20} />
                    <span>বাকি (Due)</span>
                  </button>
                  <button 
                    onClick={() => setShowTransactionModal('payment')}
                    className="flex-1 bg-green-600 text-white rounded-2xl font-bold flex items-center justify-center gap-2 active:scale-95 transition-all shadow-md"
                  >
                    <ArrowDownCircle size={20} />
                    <span>জমা (Payment)</span>
                  </button>
                  <button 
                    onClick={handleVoiceInput}
                    disabled={isVoiceLoading}
                    className={`p-4 rounded-2xl shadow-md transition-all active:scale-95 ${isVoiceLoading ? 'bg-orange-500 animate-pulse' : 'bg-blue-600'} text-white shrink-0`}
                  >
                    <Mic size={20} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {view === 'add-customer' && (
            <div className="p-6 animate-fadeIn">
              <div className="bg-white p-6 rounded-3xl shadow-sm space-y-4">
                <h2 className="text-xl font-bold text-blue-700">নতুন কাস্টমার</h2>
                <form onSubmit={(e: any) => {
                  e.preventDefault();
                  addCustomer(e.target.name.value, e.target.phone.value, Number(e.target.opening.value) || 0);
                }} className="space-y-4">
                  <input name="name" required className="w-full p-4 bg-gray-50 rounded-2xl border-none outline-none focus:ring-2 focus:ring-blue-500" placeholder="কাস্টমারের নাম" />
                  <input name="phone" required type="tel" className="w-full p-4 bg-gray-50 rounded-2xl border-none outline-none focus:ring-2 focus:ring-blue-500" placeholder="মোবাইল নম্বর" />
                  <input name="opening" type="number" className="w-full p-4 bg-gray-50 rounded-2xl border-none outline-none focus:ring-2 focus:ring-blue-500" placeholder="শুরুর বাকি (যদি থাকে)" />
                  <div className="flex gap-2 pt-4">
                    <button type="button" onClick={() => setView('list')} className="flex-1 py-4 bg-gray-100 rounded-2xl font-bold">বাতিল</button>
                    <button type="submit" className="flex-1 py-4 bg-blue-600 text-white rounded-2xl font-bold shadow-lg">সংরক্ষণ করুন</button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {view === 'reports' && (
            <div className="p-6 space-y-6 animate-fadeIn">
              <h2 className="text-2xl font-bold text-gray-800">রিপোর্ট</h2>
              <div className="bg-white p-6 rounded-3xl shadow-sm border-l-8 border-blue-600">
                <p className="text-sm text-gray-400 font-bold uppercase mb-2">দোকানের অবস্থা</p>
                <div className="space-y-3">
                  <div className="flex justify-between items-center"><span className="text-gray-500">মোট কাস্টমার:</span> <span className="font-bold">{customers.length} জন</span></div>
                  <div className="flex justify-between items-center"><span className="text-gray-500">মোট পাওনা:</span> <span className="font-bold text-red-600">{formatCurrency(customerSummaries.reduce((acc, c) => acc + (c.balance > 0 ? c.balance : 0), 0))}</span></div>
                  <div className="flex justify-between items-center"><span className="text-gray-500">মোট জমা:</span> <span className="font-bold text-green-600">{formatCurrency(customerSummaries.reduce((acc, c) => acc + (c.balance < 0 ? Math.abs(c.balance) : 0), 0))}</span></div>
                </div>
                <button onClick={() => window.print()} className="w-full mt-6 py-4 bg-blue-600 text-white rounded-2xl font-bold flex items-center justify-center gap-2 shadow-lg"><Printer size={20}/> প্রিন্ট রিপোর্ট</button>
              </div>
            </div>
          )}

          {view === 'settings' && (
            <div className="p-6 space-y-6 animate-fadeIn">
              <h2 className="text-2xl font-bold text-gray-800">সেটিংস</h2>
              <div className="bg-white p-6 rounded-3xl shadow-sm space-y-4">
                <h3 className="font-bold text-blue-600 flex items-center gap-2"><Store size={18}/> দোকান প্রোফাইল</h3>
                <form onSubmit={(e: any) => {
                  e.preventDefault();
                  setBusinessProfile({ shopName: e.target.shopName.value, ownerName: e.target.ownerName.value, phone: e.target.phone.value, address: e.target.address.value });
                  alert('প্রোফাইল আপডেট হয়েছে!');
                }} className="space-y-3">
                  <input name="shopName" defaultValue={businessProfile.shopName} className="w-full p-3 bg-gray-50 rounded-xl" placeholder="দোকানের নাম" />
                  <input name="ownerName" defaultValue={businessProfile.ownerName} className="w-full p-3 bg-gray-50 rounded-xl" placeholder="মালিকের নাম" />
                  <input name="phone" defaultValue={businessProfile.phone} className="w-full p-3 bg-gray-50 rounded-xl" placeholder="মোবাইল" />
                  <input name="address" defaultValue={businessProfile.address} className="w-full p-3 bg-gray-50 rounded-xl" placeholder="ঠিকানা" />
                  <button type="submit" className="w-full py-3 bg-blue-700 text-white rounded-xl font-bold">আপডেট</button>
                </form>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <button onClick={handleBackup} className="bg-white p-6 rounded-3xl shadow-sm text-blue-600 font-bold flex flex-col items-center gap-2"><Download/> ব্যাকআপ</button>
                <button onClick={handleRestoreClick} className="bg-white p-6 rounded-3xl shadow-sm text-orange-600 font-bold flex flex-col items-center gap-2"><Upload/> রিস্টোর</button>
                <input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" accept=".json" />
              </div>
            </div>
          )}
        </main>

        {/* List View Floating Add Button */}
        {view === 'list' && (
          <button 
            onClick={() => setView('add-customer')} 
            className="fixed bottom-24 right-6 bg-blue-600 text-white p-4 rounded-full shadow-2xl z-[90] active:scale-90 border-4 border-white transition-all no-print"
          >
            <Plus size={32} />
          </button>
        )}

        {/* PIN Verification Modal */}
        <PinModal isOpen={pinModal.isOpen} onClose={() => setPinModal({ ...pinModal, isOpen: false })} onSuccess={pinModal.onConfirm} savedPin={securityPin} title={pinModal.title} />

        {/* Transaction Entry Modal */}
        {showTransactionModal && (
          <div className="fixed inset-0 bg-black/60 z-[200] flex items-end animate-fadeIn no-print">
            <div className="bg-white w-full max-w-md mx-auto rounded-t-[40px] p-6 shadow-2xl">
              <div className="flex justify-between items-center mb-6">
                <h3 className={`text-xl font-bold ${showTransactionModal === 'due' ? 'text-red-600' : 'text-green-600'}`}>
                  {showTransactionModal === 'due' ? 'বাকি যোগ করুন' : 'জমা যোগ করুন'}
                </h3>
                <button onClick={() => setShowTransactionModal(null)} className="p-2 bg-gray-100 rounded-full"><X size={24} /></button>
              </div>
              <form onSubmit={(e: any) => {
                e.preventDefault();
                addTransaction(showTransactionModal!, Number(e.target.amount.value), e.target.description.value, e.target.date.value);
              }} className="space-y-4">
                <div className="text-center">
                  <p className="text-xs text-gray-400 font-bold mb-1 uppercase">টাকার পরিমাণ</p>
                  <input name="amount" required autoFocus type="number" className="w-full text-5xl font-black p-4 text-center outline-none border-b-4 border-gray-100 focus:border-blue-500 transition-colors" placeholder="০" />
                </div>
                <input name="description" className="w-full p-4 bg-gray-50 rounded-2xl outline-none focus:ring-2 focus:ring-blue-500" placeholder="বিবরণ (উদা: চাল ৫ কেজি)" />
                <input name="date" type="datetime-local" defaultValue={getCurrentDateTimeLocal()} className="w-full p-4 bg-gray-50 rounded-2xl outline-none focus:ring-2 focus:ring-blue-500" />
                <button type="submit" className={`w-full py-5 rounded-2xl text-white font-bold text-xl shadow-lg transition-transform active:scale-95 ${showTransactionModal === 'due' ? 'bg-red-600 shadow-red-200' : 'bg-green-600 shadow-green-200'}`}>সংরক্ষণ করুন</button>
              </form>
            </div>
          </div>
        )}

        {/* Global Nav for non-detail views */}
        {view !== 'detail' && (
          <footer className="bg-white border-t p-2 flex justify-around items-center fixed bottom-0 left-0 right-0 max-w-md mx-auto z-[95] no-print shadow-xl">
            <button onClick={() => setView('list')} className={`flex flex-col items-center p-2 rounded-xl transition-colors ${view === 'list' ? 'text-blue-600 bg-blue-50' : 'text-gray-400'}`}>
              <Users size={22} /><span className="text-[10px] font-bold mt-1">কাস্টমার</span>
            </button>
            <button onClick={() => setView('reports')} className={`flex flex-col items-center p-2 rounded-xl transition-colors ${view === 'reports' ? 'text-blue-600 bg-blue-50' : 'text-gray-400'}`}>
              <FileText size={22} /><span className="text-[10px] font-bold mt-1">রিপোর্ট</span>
            </button>
            <button onClick={() => setView('settings')} className={`flex flex-col items-center p-2 rounded-xl transition-colors ${view === 'settings' ? 'text-blue-600 bg-blue-50' : 'text-gray-400'}`}>
              <Settings size={22} /><span className="text-[10px] font-bold mt-1">সেটিংস</span>
            </button>
          </footer>
        )}
      </div>
    </div>
  );
};

export default App;
