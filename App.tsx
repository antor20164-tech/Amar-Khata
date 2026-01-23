
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Users, 
  Plus, 
  ChevronRight, 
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
  Database
} from 'lucide-react';
import { Customer, Transaction, CustomerSummary } from './types';
import { formatCurrency, formatDate, generateId } from './utils/formatters';
import { parseVoiceInput, getCustomerSummaryAI } from './services/geminiService';

// UI Components
interface TransactionRowProps {
  transaction: Transaction;
  onDelete: (id: string) => void;
}

const TransactionRow: React.FC<TransactionRowProps> = ({ transaction, onDelete }) => (
  <div className="bg-white p-4 border-b flex justify-between items-center group">
    <div className="flex-1">
      <div className="text-xs text-gray-500 mb-1">{formatDate(transaction.date)}</div>
      <div className="font-medium text-gray-800 flex items-center">
        {transaction.description || (transaction.type === 'due' ? 'বাকি' : 'জমা')}
        <button 
          onClick={(e) => { e.stopPropagation(); onDelete(transaction.id); }}
          className="ml-2 p-1 text-gray-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </div>
    <div className="text-right flex space-x-4">
      <div className="w-20">
        {transaction.type === 'due' ? (
          <span className="text-red-600 font-bold">৳{transaction.amount}</span>
        ) : '-'}
      </div>
      <div className="w-20">
        {transaction.type === 'payment' ? (
          <span className="text-green-600 font-bold">৳{transaction.amount}</span>
        ) : '-'}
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
    <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-6 animate-fadeIn">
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
                ${key === '' ? 'invisible' : 'bg-gray-100 hover:bg-gray-200 active:scale-90'}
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
  const [view, setView] = useState<'list' | 'detail' | 'add-customer' | 'settings'>('list');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [securityPin, setSecurityPin] = useState('1234'); // Default PIN
  
  // Refs
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Modals
  const [showTransactionModal, setShowTransactionModal] = useState<'due' | 'payment' | null>(null);
  const [isVoiceLoading, setIsVoiceLoading] = useState(false);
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
    if (savedCustomers) setCustomers(JSON.parse(savedCustomers));
    if (savedTransactions) setTransactions(JSON.parse(savedTransactions));
    if (savedPin) setSecurityPin(savedPin);
  }, []);

  useEffect(() => {
    localStorage.setItem('khata_customers', JSON.stringify(customers));
    localStorage.setItem('khata_transactions', JSON.stringify(transactions));
    localStorage.setItem('khata_pin', securityPin);
  }, [customers, transactions, securityPin]);

  // Derived Data
  const customerSummaries = useMemo(() => {
    return customers.map(customer => {
      const cTrans = transactions.filter(t => t.customerId === customer.id);
      const totalDue = cTrans.filter(t => t.type === 'due').reduce((acc, t) => acc + t.amount, 0) + customer.openingBalance;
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

  // Backup & Restore Functions
  const handleBackup = () => {
    const data = {
      customers,
      transactions,
      securityPin,
      backupDate: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `amar_khata_backup_${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleRestoreClick = () => {
    setPinModal({
      isOpen: true,
      title: "ডাটা রিস্টোর করতে পিন দিন",
      onConfirm: () => {
        fileInputRef.current?.click();
      }
    });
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
            alert('ডাটা রিস্টোর সফল হয়েছে!');
            setView('list');
          }
        } else {
          alert('ভুল ফাইল ফরম্যাট। অনুগ্রহ করে সঠিক ব্যাকআপ ফাইল নির্বাচন করুন।');
        }
      } catch (err) {
        alert('ফাইলটি পড়া সম্ভব হয়নি।');
      }
    };
    reader.readAsText(file);
    // Reset input so the same file can be picked again if needed
    e.target.value = '';
  };

  return (
    <div className="max-w-md mx-auto min-h-screen bg-gray-50 flex flex-col relative overflow-x-hidden">
      
      {/* Top Header */}
      <header className="bg-blue-700 text-white p-4 sticky top-0 z-20 shadow-lg">
        <div className="flex justify-between items-center">
          <div className="flex items-center space-x-2">
            <h1 className="text-xl font-bold">আমার খাতা</h1>
          </div>
          <div className="flex items-center space-x-1">
            <button onClick={() => setView('settings')} className="p-2 hover:bg-blue-600 rounded-full transition-colors">
              <Settings size={22} />
            </button>
            {view !== 'list' && (
              <button onClick={() => setView('list')} className="p-2 hover:bg-blue-600 rounded-full transition-colors">
                <Home size={22} />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 pb-24">
        {view === 'list' && (
          <div className="p-4 space-y-4 animate-fadeIn">
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-white p-4 rounded-xl shadow-sm border-l-4 border-red-500">
                <p className="text-xs text-gray-500 uppercase font-bold mb-1">মোট বাকি</p>
                <p className="text-xl font-bold text-red-600">
                  {formatCurrency(customerSummaries.reduce((acc, c) => acc + (c.balance > 0 ? c.balance : 0), 0))}
                </p>
              </div>
              <div className="bg-white p-4 rounded-xl shadow-sm border-l-4 border-green-500">
                <p className="text-xs text-gray-500 uppercase font-bold mb-1">মোট কাস্টমার</p>
                <p className="text-xl font-bold text-blue-800">{customers.length}</p>
              </div>
            </div>

            <div className="relative">
              <Search className="absolute left-3 top-3 text-gray-400" size={20} />
              <input 
                type="text" 
                placeholder="নাম বা মোবাইল দিয়ে খুঁজুন..." 
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none shadow-sm"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="space-y-3">
              {filteredCustomers.length === 0 ? (
                <div className="text-center py-10 text-gray-500">
                  কোন কাস্টমার পাওয়া যায়নি।
                </div>
              ) : (
                filteredCustomers.map(customer => (
                  <div 
                    key={customer.id} 
                    onClick={() => {
                      setSelectedCustomerId(customer.id);
                      setView('detail');
                    }}
                    className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex justify-between items-center active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <div className="flex items-center space-x-4">
                      <div className="w-12 h-12 bg-blue-100 text-blue-700 rounded-full flex items-center justify-center font-bold text-lg">
                        {customer.name.charAt(0)}
                      </div>
                      <div>
                        <h3 className="font-bold text-gray-800">{customer.name}</h3>
                        <p className="text-xs text-gray-500">{customer.phone}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className={`font-bold ${customer.balance > 0 ? 'text-red-600' : 'text-green-600'}`}>
                        {formatCurrency(Math.abs(customer.balance))}
                      </p>
                      <p className="text-[10px] text-gray-400 uppercase font-bold">
                        {customer.balance >= 0 ? 'বাকি আছে' : 'জমা আছে'}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {view === 'detail' && activeCustomer && (
          <div className="flex flex-col animate-fadeIn">
            <div className="bg-white p-6 shadow-sm border-b">
              <div className="flex justify-between items-start mb-4">
                <div>
                  <h2 className="text-2xl font-bold text-gray-800">{activeCustomer.name}</h2>
                  <div className="flex items-center text-gray-500 mt-1 space-x-2">
                    <Phone size={14} />
                    <span>{activeCustomer.phone}</span>
                  </div>
                </div>
                <div className="flex space-x-2">
                  <button onClick={() => handleSecureDeleteCustomer(activeCustomer.id)} className="p-2 text-red-500 hover:bg-red-50 rounded-full">
                    <Trash2 size={20} />
                  </button>
                </div>
              </div>
              
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-gray-50 p-2 rounded-lg">
                  <p className="text-[10px] text-gray-400 font-bold uppercase">মোট বাকি</p>
                  <p className="font-bold text-red-600">৳{activeCustomer.totalDue}</p>
                </div>
                <div className="bg-gray-50 p-2 rounded-lg">
                  <p className="text-[10px] text-gray-400 font-bold uppercase">মোট জমা</p>
                  <p className="font-bold text-green-600">৳{activeCustomer.totalPayment}</p>
                </div>
                <div className="bg-blue-50 p-2 rounded-lg border border-blue-100">
                  <p className="text-[10px] text-blue-400 font-bold uppercase">ব্যালেন্স</p>
                  <p className="font-bold text-blue-700">৳{activeCustomer.balance}</p>
                </div>
              </div>
            </div>

            <div className="p-4 bg-yellow-50 border-b border-yellow-100">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-yellow-700 uppercase flex items-center">
                  <ShieldCheck className="mr-1" size={12} /> স্মার্ট সামারি
                </span>
                {!aiSummary && (
                  <button onClick={generateSummary} className="text-xs bg-yellow-200 px-2 py-1 rounded font-bold text-yellow-800">
                    তৈরি করুন
                  </button>
                )}
              </div>
              {aiSummary && <p className="text-sm text-yellow-800 leading-relaxed italic">"{aiSummary}"</p>}
            </div>

            <div className="bg-gray-100 px-4 py-2 flex justify-between text-[10px] font-bold text-gray-500 uppercase">
              <span className="flex-1">বিবরণ ও তারিখ</span>
              <div className="flex space-x-4 text-right">
                <span className="w-20">বাকি (+)</span>
                <span className="w-20">জমা (-)</span>
              </div>
            </div>

            <div className="flex-1">
              {activeTransactions.length === 0 && (
                <div className="p-10 text-center text-gray-400">
                  কোন লেনদেন নেই।
                </div>
              )}
              {activeCustomer.openingBalance !== 0 && (
                <div className="bg-white p-4 border-b flex justify-between items-center opacity-70">
                  <div className="flex-1">
                    <div className="text-xs text-gray-500 mb-1">প্রারম্ভিক ব্যালেন্স</div>
                    <div className="font-medium text-gray-800 italic">শুরুর হিসাব</div>
                  </div>
                  <div className="text-right flex space-x-4">
                    <div className="w-20 text-red-600 font-bold">৳{activeCustomer.openingBalance}</div>
                    <div className="w-20">-</div>
                  </div>
                </div>
              )}
              {activeTransactions.map(t => (
                <TransactionRow 
                  key={t.id} 
                  transaction={t} 
                  onDelete={handleSecureDeleteTransaction}
                />
              ))}
            </div>

            <div className="fixed bottom-6 left-0 right-0 px-6 flex justify-between space-x-4 max-w-md mx-auto z-10">
              <button 
                onClick={() => setShowTransactionModal('due')}
                className="flex-1 bg-red-600 text-white py-4 rounded-2xl shadow-xl flex items-center justify-center space-x-2 font-bold active:scale-95 transition-all"
              >
                <ArrowUpCircle size={20} />
                <span>বাকি (Due)</span>
              </button>
              <button 
                onClick={() => setShowTransactionModal('payment')}
                className="flex-1 bg-green-600 text-white py-4 rounded-2xl shadow-xl flex items-center justify-center space-x-2 font-bold active:scale-95 transition-all"
              >
                <ArrowDownCircle size={20} />
                <span>জমা (Payment)</span>
              </button>
            </div>
          </div>
        )}

        {view === 'add-customer' && (
          <div className="p-6 bg-white rounded-xl m-4 shadow-sm animate-fadeIn">
            <h2 className="text-xl font-bold mb-6 text-blue-800">নতুন কাস্টমার যোগ করুন</h2>
            <form onSubmit={(e: any) => {
              e.preventDefault();
              addCustomer(
                e.target.name.value,
                e.target.phone.value,
                Number(e.target.opening.value) || 0
              );
            }}>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-bold text-gray-600 mb-1">কাস্টমারের নাম</label>
                  <input name="name" required type="text" className="w-full p-3 border rounded-xl outline-none focus:ring-2 focus:ring-blue-500" placeholder="উদা: আব্দুল করিম" />
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-600 mb-1">মোবাইল নম্বর</label>
                  <input name="phone" required type="tel" className="w-full p-3 border rounded-xl outline-none focus:ring-2 focus:ring-blue-500" placeholder="০১XXXXXXXXX" />
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-600 mb-1">পূর্বের বাকি (ঐচ্ছিক)</label>
                  <input name="opening" type="number" className="w-full p-3 border rounded-xl outline-none focus:ring-2 focus:ring-blue-500" placeholder="৳ ০.০০" />
                </div>
                <div className="pt-4 flex space-x-3">
                  <button type="button" onClick={() => setView('list')} className="flex-1 py-3 bg-gray-100 text-gray-600 font-bold rounded-xl">বাতিল</button>
                  <button type="submit" className="flex-1 py-3 bg-blue-600 text-white font-bold rounded-xl shadow-lg">সংরক্ষণ করুন</button>
                </div>
              </div>
            </form>
          </div>
        )}

        {view === 'settings' && (
          <div className="p-6 space-y-6 animate-fadeIn pb-32">
            <h2 className="text-2xl font-bold text-gray-800 flex items-center">
              <Settings className="mr-2" /> সেটিংস
            </h2>
            
            {/* PIN Settings */}
            <div className="bg-white p-6 rounded-2xl shadow-sm space-y-4">
              <div className="flex items-center space-x-3 text-blue-700 mb-2">
                <Lock size={20} />
                <h3 className="font-bold">নিরাপত্তা (PIN)</h3>
              </div>
              <p className="text-sm text-gray-500">আপনার তথ্য মুছার আগে এই পিনটি প্রয়োজন হবে। ডিফল্ট পিন: <span className="font-bold text-blue-600">{securityPin === '1234' ? '1234' : 'সক্রিয়'}</span></p>
              
              <form onSubmit={(e: any) => {
                e.preventDefault();
                const newPin = e.target.newPin.value;
                if (newPin.length === 4) {
                  setSecurityPin(newPin);
                  alert('পিন সফলভাবে পরিবর্তন করা হয়েছে!');
                  e.target.reset();
                } else {
                  alert('পিন অবশ্যই ৪ সংখ্যার হতে হবে');
                }
              }} className="space-y-4 pt-2">
                <input 
                  name="newPin" 
                  type="password" 
                  maxLength={4}
                  pattern="\d{4}"
                  placeholder="নতুন ৪ সংখ্যার পিন দিন"
                  className="w-full p-3 border-b-2 border-gray-100 focus:border-blue-500 outline-none text-2xl tracking-widest text-center"
                />
                <button type="submit" className="w-full py-3 bg-blue-600 text-white font-bold rounded-xl">
                  পিন পরিবর্তন করুন
                </button>
              </form>
            </div>

            {/* Backup & Restore Settings */}
            <div className="bg-white p-6 rounded-2xl shadow-sm space-y-4">
              <div className="flex items-center space-x-3 text-blue-700 mb-2">
                <Database size={20} />
                <h3 className="font-bold">ডাটা ব্যাকআপ ও রিস্টোর</h3>
              </div>
              <p className="text-sm text-gray-500">আপনার ডাটা ফাইল হিসেবে ডাউনলোড করে নিরাপদ জায়গায় রাখুন। পরে রিস্টোর করতে পারবেন।</p>
              
              <div className="grid grid-cols-2 gap-4">
                <button 
                  onClick={handleBackup}
                  className="flex flex-col items-center justify-center p-4 bg-blue-50 rounded-xl border-2 border-dashed border-blue-200 text-blue-700 hover:bg-blue-100 transition-colors"
                >
                  <Download className="mb-2" size={24} />
                  <span className="text-xs font-bold">ব্যাকআপ ডাউনলোড</span>
                </button>
                <button 
                  onClick={handleRestoreClick}
                  className="flex flex-col items-center justify-center p-4 bg-orange-50 rounded-xl border-2 border-dashed border-orange-200 text-orange-700 hover:bg-orange-100 transition-colors"
                >
                  <Upload className="mb-2" size={24} />
                  <span className="text-xs font-bold">রিস্টোর করুন</span>
                </button>
              </div>
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileChange} 
                className="hidden" 
                accept=".json"
              />
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-sm text-center">
              <p className="text-xs text-gray-400">ভার্সন ১.০.০</p>
              <p className="text-xs text-gray-400 mt-1">আমার খাতা - আপনার বিশ্বস্ত ডিজিটাল লেজার</p>
            </div>
          </div>
        )}
      </main>

      {/* Floating Buttons */}
      {view === 'list' && (
        <button 
          onClick={() => setView('add-customer')}
          className="fixed bottom-8 right-8 bg-blue-600 text-white p-4 rounded-full shadow-2xl z-30 active:scale-90 transition-all border-4 border-white"
        >
          <Plus size={32} />
        </button>
      )}

      {view === 'detail' && (
        <button 
          onClick={handleVoiceInput}
          disabled={isVoiceLoading}
          className={`fixed bottom-24 right-8 p-4 rounded-full shadow-2xl z-30 transition-all border-4 border-white ${isVoiceLoading ? 'bg-orange-500 animate-pulse' : 'bg-blue-600'} text-white`}
        >
          <Mic size={24} />
        </button>
      )}

      {/* Pin Verification Modal */}
      <PinModal 
        isOpen={pinModal.isOpen}
        onClose={() => setPinModal({ ...pinModal, isOpen: false })}
        onSuccess={pinModal.onConfirm}
        savedPin={securityPin}
        title={pinModal.title}
      />

      {/* Transaction Modal */}
      {showTransactionModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end animate-fadeIn">
          <div className="bg-white w-full max-w-md mx-auto rounded-t-3xl p-6 shadow-2xl transform transition-transform duration-300 translate-y-0">
            <div className="flex justify-between items-center mb-6">
              <h3 className={`text-xl font-bold ${showTransactionModal === 'due' ? 'text-red-600' : 'text-green-600'}`}>
                {showTransactionModal === 'due' ? 'বাকি যোগ করুন' : 'জমা যোগ করুন'}
              </h3>
              <button onClick={() => setShowTransactionModal(null)} className="p-2 hover:bg-gray-100 rounded-full">
                <X size={24} />
              </button>
            </div>
            
            <form onSubmit={(e: any) => {
              e.preventDefault();
              addTransaction(
                showTransactionModal!,
                Number(e.target.amount.value),
                e.target.description.value,
                e.target.date.value
              );
            }}>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-bold text-gray-600 mb-1">টাকার পরিমাণ</label>
                  <input name="amount" required autoFocus type="number" className="w-full text-3xl font-bold p-3 border-b-2 border-gray-200 outline-none focus:border-blue-500 text-center" placeholder="৳ ০" />
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-600 mb-1">বিবরণ</label>
                  <input name="description" type="text" className="w-full p-3 border rounded-xl outline-none focus:ring-2 focus:ring-blue-500" placeholder="উদা: চাল ৫ কেজি" />
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-600 mb-1">তারিখ ও সময়</label>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-3.5 text-gray-400" size={18} />
                    <input 
                      name="date" 
                      type="datetime-local" 
                      defaultValue={getCurrentDateTimeLocal()}
                      className="w-full pl-10 pr-3 py-3 border rounded-xl outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50" 
                    />
                  </div>
                </div>
                <button type="submit" className={`w-full py-4 rounded-xl text-white font-bold text-lg shadow-lg ${showTransactionModal === 'due' ? 'bg-red-600' : 'bg-green-600'}`}>
                  সংরক্ষণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Footer Navigation */}
      {view === 'list' && (
        <footer className="bg-white border-t p-2 flex justify-around items-center fixed bottom-0 left-0 right-0 max-w-md mx-auto z-20">
          <button onClick={() => setView('list')} className="flex flex-col items-center p-2 text-blue-600">
            <Users size={24} />
            <span className="text-[10px] font-bold mt-1">কাস্টমার</span>
          </button>
          <button className="flex flex-col items-center p-2 text-gray-400 opacity-50">
            <FileText size={24} />
            <span className="text-[10px] font-bold mt-1">রিপোর্ট</span>
          </button>
        </footer>
      )}
    </div>
  );
};

export default App;
