
export const formatCurrency = (amount: number): string => {
  return `৳${amount.toLocaleString('bn-BD')}`;
};

export const formatDate = (dateString: string): string => {
  const date = new Date(dateString);
  return date.toLocaleDateString('bn-BD', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

export const generateId = () => Math.random().toString(36).substr(2, 9);
