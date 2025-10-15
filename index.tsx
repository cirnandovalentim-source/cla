import React, { useState, useEffect, useMemo } from 'react';
import { createRoot } from 'react-dom/client';

declare const jspdf: any;

// --- Interfaces (Data Structures) ---
interface Customer {
  id: string;
  name: string;
  address: string;
  phone: string;
  photo?: string;
}

interface Product {
  id: string;
  name: string;
  price: number;
  photo?: string;
}

interface SaleItem {
  productId: string;
  name: string;
  price: number; // Price at the time of sale
  quantity: number;
}

interface Sale {
  id: string;
  customerId: string;
  // New structure
  items?: SaleItem[];
  // Old structure for backward compatibility
  productId?: string;
  product?: string;
  totalAmount: number;
  installments: number;
  saleDate: string;
}

interface Payment {
  id:string;
  saleId: string;
  customerId: string;
  installmentNumber: number;
  amount: number;
  dueDate: string;
  paid: boolean;
  paymentDate: string | null;
}

interface Theme {
    primaryColor: string;
    secondaryColor: string;
    backgroundColor: string;
}

interface Notification {
  id: string;
  type: 'overdue' | 'upcoming';
  message: string;
  customerName: string;
  customerId: string;
}


// --- Custom Hook for localStorage ---
function useLocalStorage<T>(key: string, initialValue: T): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [storedValue, setStoredValue] = useState<T>(() => {
    try {
      const item = window.localStorage.getItem(key);
      return item ? JSON.parse(item) : initialValue;
    } catch (error) {
      console.error(error);
      return initialValue;
    }
  });

  const setValue: React.Dispatch<React.SetStateAction<T>> = (value) => {
    try {
      const valueToStore = value instanceof Function ? value(storedValue) : value;
      setStoredValue(valueToStore);
      window.localStorage.setItem(key, JSON.stringify(valueToStore));
    } catch (error) {
      console.error(error);
    }
  };

  return [storedValue, setValue];
}

// --- Helper Functions ---
const formatDate = (dateString: string) => new Date(dateString).toLocaleDateString('pt-BR', { timeZone: 'UTC' });
const formatCurrency = (amount: number) => amount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const generateId = () => Date.now().toString(36) + Math.random().toString(36).substr(2);
const toInputDate = (isoDate: string) => isoDate.split('T')[0];
const fromInputDate = (dateStr: string) => new Date(dateStr + 'T00:00:00').toISOString();
const handleFileRead = (file: File, callback: (result: string) => void) => {
    const reader = new FileReader();
    reader.onloadend = () => {
        callback(reader.result as string);
    };
    reader.readAsDataURL(file);
};
const formatPhoneNumberForWhatsApp = (phone: string) => phone.replace(/\D/g, '');

const darkenColor = (hex: string, percent: number): string => {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) {
        return hex; 
    }
    let r = parseInt(hex.substring(1, 3), 16);
    let g = parseInt(hex.substring(3, 5), 16);
    let b = parseInt(hex.substring(5, 7), 16);
    const factor = (100 - percent) / 100;
    r = Math.round(r * factor);
    g = Math.round(g * factor);
    b = Math.round(b * factor);
    r = Math.max(0, Math.min(255, r));
    g = Math.max(0, Math.min(255, g));
    b = Math.max(0, Math.min(255, b));
    const toHex = (c: number) => c.toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
};

const generatePaymentReceiptPDF = (customer: Customer, payment: Payment) => {
    const { jsPDF } = jspdf;
    const doc = new jsPDF();

    // Add content to the doc
    doc.setFontSize(22);
    doc.text("Comprovante de Pagamento", 105, 20, { align: "center" });

    doc.setFontSize(12);
    doc.text(`Recebemos de: ${customer.name}`, 14, 40);
    doc.text(`Telefone: ${customer.phone || 'N/A'}`, 14, 47);
    doc.text(`Endereço: ${customer.address || 'N/A'}`, 14, 54);

    doc.line(14, 60, 196, 60); // separator line

    doc.setFontSize(16);
    doc.text("Detalhes do Pagamento", 14, 70);

    doc.setFontSize(12);
    doc.text(`Valor Pago:`, 14, 80);
    doc.setFont("helvetica", "bold");
    doc.text(`${formatCurrency(payment.amount)}`, 60, 80);

    doc.setFont("helvetica", "normal");
    doc.text(`Data do Pagamento:`, 14, 87);
    doc.text(`${payment.paymentDate ? formatDate(payment.paymentDate) : 'N/A'}`, 60, 87);

    doc.text(`Referente à Parcela:`, 14, 94);
    doc.text(`${payment.installmentNumber}`, 60, 94);

    doc.text(`ID da Venda:`, 14, 101);
    doc.text(`${payment.saleId}`, 60, 101);

    doc.line(14, 110, 196, 110); // separator line

    doc.setFontSize(10);
    doc.setTextColor(150);
    const generationDate = new Date().toLocaleString('pt-BR');
    doc.text(`Gerado por Vendas Porta a Porta em ${generationDate}`, 105, 120, { align: "center" });

    doc.save(`recibo_${customer.name.split(' ')[0]}_${payment.id}.pdf`);
};

const generateWhatsAppMessage = (customer: Customer, sale: Sale, payments: Payment[]): string => {
    let message = `Olá ${customer.name.split(' ')[0]},\n\n`;
    message += `Obrigado pela sua compra!\n\n`;
    message += `*Resumo da sua compra:*\n`;

    if (sale.items && sale.items.length > 0) {
        sale.items.forEach(item => {
            message += `*- ${item.quantity}x ${item.name} (${formatCurrency(item.price)} cada)\n`;
        });
    } else {
        message += `*- Produto:* ${sale.product}\n`;
    }

    message += `*- Valor Total:* ${formatCurrency(sale.totalAmount)}\n`;
    message += `*- Parcelas:* ${sale.installments}\n\n`;
    message += `*Detalhes das parcelas:*\n`;
    
    payments.sort((a,b) => a.installmentNumber - b.installmentNumber).forEach(p => {
        message += `${p.installmentNumber}. ${formatCurrency(p.amount)} - Vencimento: ${formatDate(p.dueDate)}\n`;
    });

    message += `\nQualquer dúvida, estou à disposição!`;
    return message;
};

const generatePaymentReceiptMessage = (customer: Customer, payment: Payment, outstandingBalance: number): string => {
    let message = `Olá ${customer.name.split(' ')[0]},\n\n`;
    message += `Confirmamos o recebimento do pagamento da sua parcela!\n\n`;
    message += `*Detalhes do Pagamento:*\n`;
    message += `*- Valor Pago:* ${formatCurrency(payment.amount)}\n`;
    message += `*- Data do Pagamento:* ${payment.paymentDate ? formatDate(payment.paymentDate) : 'Hoje'}\n`;
    message += `*- Referente à parcela:* ${payment.installmentNumber}\n\n`;
    message += `Seu saldo devedor atual é de *${formatCurrency(outstandingBalance)}*.\n\n`;
    message += `Agradecemos pela sua pontualidade!`;
    return message;
};

const generateOutstandingBalanceMessage = (customer: Customer, payments: Payment[], outstandingBalance: number): string => {
    const unpaidPayments = payments.filter(p => !p.paid)
        .sort((a,b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());

    if (outstandingBalance <= 0 || unpaidPayments.length === 0) {
        let message = `Olá ${customer.name.split(' ')[0]},\n\n`;
        message += `Verificamos aqui e você não possui nenhuma pendência conosco. Agradecemos pela sua parceria e pontualidade!`;
        message += `\n\nQualquer dúvida, estamos à disposição!`;
        return message;
    }

    let message = `Olá ${customer.name.split(' ')[0]},\n\n`;
    message += `Espero que esteja tudo bem! Passando para enviar um resumo das suas parcelas em aberto.\n\n`;
    message += `*Saldo Devedor Total:* ${formatCurrency(outstandingBalance)}\n\n`;
    
    const today = new Date();
    today.setHours(0,0,0,0);
    const overduePayments = unpaidPayments.filter(p => new Date(p.dueDate) < today);
    const upcomingPayments = unpaidPayments.filter(p => new Date(p.dueDate) >= today);

    if (overduePayments.length > 0) {
        message += `*Parcelas Atrasadas:*\n`;
        overduePayments.forEach(p => {
             message += `- Parcela ${p.installmentNumber}: ${formatCurrency(p.amount)} (Venceu em: ${formatDate(p.dueDate)})\n`;
        });
        message += `\n`;
    }

    if (upcomingPayments.length > 0) {
        message += `*Próximos Vencimentos:*\n`;
        upcomingPayments.forEach(p => {
             message += `- Parcela ${p.installmentNumber}: ${formatCurrency(p.amount)} (Vence em: ${formatDate(p.dueDate)})\n`;
        });
         message += `\n`;
    }

    message += `Para facilitar, você pode realizar o pagamento via PIX ou como preferir.\n\n`;
    message += `Agradecemos pela sua atenção!`;
    return message;
};


// --- Components ---

const Modal: React.FC<{onClose: () => void, children: React.ReactNode}> = ({ onClose, children }) => {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
};

const AddCustomerForm: React.FC<{onAddCustomer: (customer: Omit<Customer, 'id'>) => void, onClose: () => void}> = ({ onAddCustomer, onClose }) => {
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
        handleFileRead(e.target.files[0], setPhoto);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
        alert("O nome do cliente é obrigatório.");
        return;
    }
    onAddCustomer({ name, address, phone, photo: photo || undefined });
    onClose();
  };

  return (
    <form onSubmit={handleSubmit}>
      <h2>Novo Cliente</h2>
        <div className="form-group">
            <label>Foto do Cliente</label>
            <div className="image-preview-container">
                {photo ? (
                    <img src={photo} alt="Pré-visualização" className="form-image-preview" />
                ) : (
                    <div className="form-image-placeholder"></div>
                )}
                <label htmlFor="customer-photo-upload" className="file-upload-label btn">
                    {photo ? 'Trocar Foto' : 'Carregar Foto'}
                </label>
                <input id="customer-photo-upload" type="file" accept="image/*" onChange={handlePhotoChange} style={{ display: 'none' }} />
            </div>
        </div>
      <div className="form-group">
        <label htmlFor="name">Nome Completo</label>
        <input id="name" type="text" value={name} onChange={(e) => setName(e.target.value)} required />
      </div>
      <div className="form-group">
        <label htmlFor="address">Endereço</label>
        <input id="address" type="text" value={address} onChange={(e) => setAddress(e.target.value)} />
      </div>
      <div className="form-group">
        <label htmlFor="phone">Telefone</label>
        <input id="phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </div>
      <div className="form-actions">
        <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
        <button type="submit" className="btn btn-primary">Salvar</button>
      </div>
    </form>
  );
};

const EditCustomerForm: React.FC<{
  customer: Customer;
  onEditCustomer: (customer: Customer) => void;
  onClose: () => void;
}> = ({ customer, onEditCustomer, onClose }) => {
  const [name, setName] = useState(customer.name);
  const [address, setAddress] = useState(customer.address);
  const [phone, setPhone] = useState(customer.phone);
  const [photo, setPhoto] = useState<string | null>(customer.photo || null);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
        handleFileRead(e.target.files[0], setPhoto);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
        alert("O nome do cliente é obrigatório.");
        return;
    }
    onEditCustomer({ ...customer, name, address, phone, photo: photo || undefined });
    onClose();
  };

  return (
    <form onSubmit={handleSubmit}>
      <h2>Editar Cliente</h2>
        <div className="form-group">
            <label>Foto do Cliente</label>
            <div className="image-preview-container">
                {photo ? (
                    <img src={photo} alt="Pré-visualização" className="form-image-preview" />
                ) : (
                    <div className="form-image-placeholder"></div>
                )}
                <label htmlFor="customer-photo-upload-edit" className="file-upload-label btn">
                    {photo ? 'Trocar Foto' : 'Carregar Foto'}
                </label>
                <input id="customer-photo-upload-edit" type="file" accept="image/*" onChange={handlePhotoChange} style={{ display: 'none' }} />
            </div>
        </div>
      <div className="form-group">
        <label htmlFor="name-edit">Nome Completo</label>
        <input id="name-edit" type="text" value={name} onChange={(e) => setName(e.target.value)} required />
      </div>
      <div className="form-group">
        <label htmlFor="address-edit">Endereço</label>
        <input id="address-edit" type="text" value={address} onChange={(e) => setAddress(e.target.value)} />
      </div>
      <div className="form-group">
        <label htmlFor="phone-edit">Telefone</label>
        <input id="phone-edit" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </div>
      <div className="form-actions">
        <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
        <button type="submit" className="btn btn-primary">Salvar Alterações</button>
      </div>
    </form>
  );
};

const AddProductForm: React.FC<{ onAddProduct: (product: Omit<Product, 'id'>) => void, onClose: () => void, product?: Product }> = ({ onAddProduct, onClose, product }) => {
    const [name, setName] = useState(product?.name || '');
    const [price, setPrice] = useState(product?.price.toString() || '');
    const [photo, setPhoto] = useState<string | null>(product?.photo || null);

    const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            handleFileRead(e.target.files[0], setPhoto);
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const priceValue = parseFloat(price);
        if (!name.trim() || isNaN(priceValue) || priceValue <= 0) {
            alert("Por favor, insira nome e preço válidos para o produto.");
            return;
        }
        onAddProduct({ name, price: priceValue, photo: photo || undefined });
        onClose();
    };

    return (
        <form onSubmit={handleSubmit}>
            <h2>{product ? 'Editar Produto' : 'Novo Produto'}</h2>
             <div className="form-group">
                <label>Foto do Produto</label>
                <div className="image-preview-container">
                    {photo ? (
                        <img src={photo} alt="Pré-visualização" className="form-image-preview" />
                    ) : (
                        <div className="form-image-placeholder"></div>
                    )}
                    <label htmlFor="product-photo-upload" className="file-upload-label btn">
                        {photo ? 'Trocar Foto' : 'Carregar Foto'}
                    </label>
                    <input id="product-photo-upload" type="file" accept="image/*" onChange={handlePhotoChange} style={{ display: 'none' }} />
                </div>
            </div>
            <div className="form-group">
                <label htmlFor="productName">Nome do Produto</label>
                <input id="productName" type="text" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="form-group">
                <label htmlFor="productPrice">Preço (R$)</label>
                <input id="productPrice" type="number" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} required />
            </div>
            <div className="form-actions">
                <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
                <button type="submit" className="btn btn-primary">Salvar</button>
            </div>
        </form>
    );
};

const AddSaleForm: React.FC<{ customerId: string, products: Product[], onAddSale: (sale: Omit<Sale, 'id' | 'product' | 'productId'>) => void, onClose: () => void }> = ({ customerId, products, onAddSale, onClose }) => {
    const [cart, setCart] = useState<SaleItem[]>([]);
    const [installments, setInstallments] = useState('1');
    const [searchTerm, setSearchTerm] = useState('');

    const totalAmount = useMemo(() => cart.reduce((sum, item) => sum + (item.price * item.quantity), 0), [cart]);

    const addToCart = (product: Product) => {
        setCart(currentCart => {
            const existingItem = currentCart.find(item => item.productId === product.id);
            if (existingItem) {
                return currentCart.map(item =>
                    item.productId === product.id ? { ...item, quantity: item.quantity + 1 } : item
                );
            }
            return [...currentCart, { productId: product.id, name: product.name, price: product.price, quantity: 1 }];
        });
    };

    const updateQuantity = (productId: string, newQuantity: number) => {
        setCart(currentCart => {
            if (newQuantity <= 0) {
                return currentCart.filter(item => item.productId !== productId);
            }
            return currentCart.map(item =>
                item.productId === productId ? { ...item, quantity: newQuantity } : item
            );
        });
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const numInstallments = parseInt(installments, 10);

        if (cart.length === 0 || isNaN(numInstallments) || numInstallments <= 0) {
            alert('Adicione produtos ao carrinho e defina um número de parcelas válido.');
            return;
        }

        onAddSale({
            customerId,
            items: cart,
            totalAmount,
            installments: numInstallments,
            saleDate: new Date().toISOString(),
        });
    };

    const filteredProducts = products.filter(p => p.name.toLowerCase().includes(searchTerm.toLowerCase()));

    return (
        <form onSubmit={handleSubmit} className="add-sale-form">
            <h2>Nova Venda</h2>

            <div className="sale-cart-section card">
                <h3>Carrinho</h3>
                {cart.length === 0 ? (
                    <p className="empty-state-text">O carrinho está vazio.</p>
                ) : (
                    <div className="cart-items-list">
                        {cart.map(item => (
                            <div key={item.productId} className="cart-item">
                                <div className="cart-item-info">
                                    <p className="cart-item-name">{item.name}</p>
                                    <p className="cart-item-price">{formatCurrency(item.price)}</p>
                                </div>
                                <div className="cart-item-controls">
                                    <button type="button" onClick={() => updateQuantity(item.productId, item.quantity - 1)}>-</button>
                                    <input type="number" value={item.quantity} onChange={(e) => updateQuantity(item.productId, parseInt(e.target.value) || 0)} />
                                    <button type="button" onClick={() => updateQuantity(item.productId, item.quantity + 1)}>+</button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
                <div className="cart-total">
                    <strong>Total:</strong>
                    <span>{formatCurrency(totalAmount)}</span>
                </div>
            </div>

            <div className="sale-products-section card">
                <h3>Produtos Disponíveis</h3>
                <div className="form-group">
                     <input
                        type="text"
                        placeholder="Buscar produto..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>
                <div className="available-products-list">
                    {filteredProducts.map(p => (
                        <div key={p.id} className="available-product-item" onClick={() => addToCart(p)}>
                            <div className="product-item-info">
                                <p className="product-item-name">{p.name}</p>
                                <p className="product-item-price">{formatCurrency(p.price)}</p>
                            </div>
                            <button type="button" className="btn-add-to-cart">+</button>
                        </div>
                    ))}
                     {filteredProducts.length === 0 && <p className="empty-state-text">Nenhum produto encontrado.</p>}
                </div>
            </div>

            <div className="card">
                <div className="form-group">
                    <label htmlFor="installments">Número de Parcelas</label>
                    <input id="installments" type="number" min="1" value={installments} onChange={(e) => setInstallments(e.target.value)} required />
                </div>
            </div>

            <div className="form-actions">
                <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
                <button type="submit" className="btn btn-primary" disabled={cart.length === 0}>Gerar Parcelas</button>
            </div>
        </form>
    );
};


const EditInstallmentsForm: React.FC<{ saleData: Omit<Sale, 'id'>, onSave: (payments: Omit<Payment, 'id' | 'saleId'>[]) => void, onClose: () => void }> = ({ saleData, onSave, onClose }) => {
    const [localPayments, setLocalPayments] = useState<Omit<Payment, 'id' | 'saleId'>[]>([]);

    useEffect(() => {
        const installmentAmount = saleData.totalAmount / saleData.installments;
        const saleDate = new Date(saleData.saleDate);
        const generatedPayments: Omit<Payment, 'id' | 'saleId'>[] = [];
        let accumulatedAmount = 0;

        for (let i = 1; i <= saleData.installments; i++) {
            const dueDate = new Date(saleDate);
            dueDate.setUTCMonth(dueDate.getUTCMonth() + i);
            let currentInstallmentAmount;
             if (i === saleData.installments) {
                 // Last installment gets the remainder to avoid rounding issues
                 currentInstallmentAmount = saleData.totalAmount - accumulatedAmount;
            } else {
                currentInstallmentAmount = parseFloat(installmentAmount.toFixed(2));
                accumulatedAmount += currentInstallmentAmount;
            }

            generatedPayments.push({
                customerId: saleData.customerId,
                installmentNumber: i,
                amount: currentInstallmentAmount,
                dueDate: dueDate.toISOString(),
                paid: false,
                paymentDate: null,
            });
        }
        setLocalPayments(generatedPayments);
    }, [saleData]);

    const handleAmountChange = (index: number, newAmount: number) => {
        const updatedPayments = [...localPayments];
        updatedPayments[index].amount = newAmount;
        setLocalPayments(updatedPayments);
    };

    const handleDateChange = (index: number, newDate: string) => {
        const updatedPayments = [...localPayments];
        updatedPayments[index].dueDate = fromInputDate(newDate);
        setLocalPayments(updatedPayments);
    };

    const totalFromInstallments = useMemo(() => localPayments.reduce((sum, p) => sum + p.amount, 0), [localPayments]);
    const isTotalMismatch = Math.abs(totalFromInstallments - saleData.totalAmount) > 0.001; // Tolerance for float precision

    const handleSubmit = () => {
        if (isTotalMismatch) {
            alert('A soma das parcelas deve ser igual ao valor total da venda.');
            return;
        }
        onSave(localPayments);
    };

    return (
        <div>
            <h2>Editar Parcelas</h2>
            <div className="installments-summary">
                <span>Valor Total: <strong>{formatCurrency(saleData.totalAmount)}</strong></span>
                <span className={isTotalMismatch ? 'mismatch' : ''}>Soma das Parcelas: <strong>{formatCurrency(totalFromInstallments)}</strong></span>
            </div>
            <div className="installments-editor-list">
                {localPayments.map((p, index) => (
                    <div key={index} className="installment-editor-item">
                        <span className="installment-number">Parcela {p.installmentNumber}/{saleData.installments}</span>
                        <div className="form-group">
                            <label>Valor (R$)</label>
                            <input
                                type="number"
                                step="0.01"
                                value={p.amount.toFixed(2)}
                                onChange={(e) => handleAmountChange(index, parseFloat(e.target.value) || 0)}
                            />
                        </div>
                        <div className="form-group">
                            <label>Vencimento</label>
                            <input
                                type="date"
                                value={toInputDate(p.dueDate)}
                                onChange={(e) => handleDateChange(index, e.target.value)}
                            />
                        </div>
                    </div>
                ))}
            </div>
            {isTotalMismatch && <p className="error-message">Ajuste os valores das parcelas para que a soma seja igual ao valor total da venda.</p>}
            <div className="form-actions">
                <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
                <button type="button" className="btn btn-primary" onClick={handleSubmit} disabled={isTotalMismatch}>Salvar Venda</button>
            </div>
        </div>
    );
};

const EditPaymentForm: React.FC<{
    payment: Payment;
    customerName: string;
    onSave: (paymentId: string, newDueDate: string, newAmount: number) => void;
    onClose: () => void;
}> = ({ payment, customerName, onSave, onClose }) => {
    const [newDueDate, setNewDueDate] = useState(toInputDate(payment.dueDate));
    const [newAmount, setNewAmount] = useState(payment.amount);

    const handleSubmit = () => {
        if (!newDueDate) {
            alert("Por favor, selecione uma nova data.");
            return;
        }
        onSave(payment.id, fromInputDate(newDueDate), newAmount);
    };

    return (
        <div>
            <h2>Editar Parcela</h2>
            <p><strong>Cliente:</strong> {customerName}</p>
            <p><strong>Parcela:</strong> {payment.installmentNumber}</p>
            <div className="form-group" style={{marginTop: '1.5rem'}}>
                <label htmlFor="newAmount">Novo Valor (R$)</label>
                <input
                    type="number"
                    step="0.01"
                    id="newAmount"
                    value={newAmount}
                    onChange={(e) => setNewAmount(parseFloat(e.target.value) || 0)}
                />
            </div>
            <div className="form-group">
                <label htmlFor="newDueDate">Nova Data de Vencimento</label>
                <input
                    type="date"
                    id="newDueDate"
                    value={newDueDate}
                    onChange={(e) => setNewDueDate(e.target.value)}
                />
            </div>
            <div className="form-actions">
                <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
                <button type="button" className="btn btn-primary" onClick={handleSubmit}>Salvar</button>
            </div>
        </div>
    );
};

const ActionCard: React.FC<{icon: string; label: string; onClick: () => void;}> = ({ icon, label, onClick }) => (
    <div className="action-card" onClick={onClick}>
        <span className="material-symbols-outlined">{icon}</span>
        <p>{label}</p>
    </div>
);


const Dashboard: React.FC<{
    payments: (Payment & { customerName: string })[], 
    onNavigate: (view: View) => void,
    onOpenModal: (modal: ModalType) => void,
    onSelectPayment: (payment: Payment) => void, 
    customBanner: string | null;
}> = ({ payments, onNavigate, onOpenModal, onSelectPayment, customBanner }) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const { upcoming, overdue, totalReceivable, totalOverdue } = useMemo(() => {
        const unpaid = payments.filter(p => !p.paid);
        const upcoming = unpaid
            .filter(p => new Date(p.dueDate) >= today)
            .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
        const overdue = unpaid
            .filter(p => new Date(p.dueDate) < today)
            .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
        const totalReceivable = unpaid.reduce((sum, p) => sum + p.amount, 0);
        const totalOverdue = overdue.reduce((sum, p) => sum + p.amount, 0);
        return { upcoming, overdue, totalReceivable, totalOverdue };
    }, [payments, today]);
    
    return (
        <div className="dashboard-container">
            {customBanner && <img src={customBanner} alt="Banner" className="dashboard-banner" />}
            <div className="balance-card">
                <p className="balance-label">Saldo a receber</p>
                <h2 className="balance-amount">{formatCurrency(totalReceivable)}</h2>
                {totalOverdue > 0 && (
                    <p className="balance-overdue">
                        <strong>{formatCurrency(totalOverdue)}</strong> vencido
                    </p>
                )}
                 <button className="btn-new-sale" onClick={() => onNavigate('CUSTOMERS')}>
                    Nova Venda
                 </button>
            </div>

            <div className="action-grid">
                <ActionCard icon="event_note" label="Agenda" onClick={() => onNavigate('AGENDA')} />
                <ActionCard icon="group" label="Clientes" onClick={() => onNavigate('CUSTOMERS')} />
                <ActionCard icon="add_circle" label="Cadastros" onClick={() => onOpenModal('REGISTRATIONS')} />
                <ActionCard icon="receipt_long" label="Relatórios" onClick={() => onNavigate('REPORTS')} />
            </div>

            {overdue.length > 0 && (
                <div className="dashboard-list-section">
                    <h2 className="section-title overdue-title">Cobranças Atrasadas</h2>
                    <div className="list-container">
                        {overdue.slice(0, 5).map(p => ( // Show first 5
                            <PaymentItem key={p.id} payment={p} onSelect={onSelectPayment} isOverdue={true} />
                        ))}
                    </div>
                </div>
            )}
            
            {upcoming.length > 0 && (
                 <div className="dashboard-list-section">
                    <h2 className="section-title">Próximos Vencimentos</h2>
                     <div className="list-container">
                        {upcoming.slice(0, 5).map(p => (
                            <PaymentItem key={p.id} payment={p} onSelect={onSelectPayment} />
                        ))}
                    </div>
                </div>
            )}
            
            {payments.length === 0 && (
                 <div className="card empty-state">
                    <h3>Nenhuma cobrança pendente.</h3>
                    <p>Clique em "Nova Venda" para começar.</p>
                </div>
            )}
        </div>
    );
};

const CustomerList: React.FC<{ customers: Customer[], onSelectCustomer: (id: string) => void }> = ({ customers, onSelectCustomer }) => {
  const [searchTerm, setSearchTerm] = useState('');

  const filteredCustomers = customers.filter(c =>
    c.name.toLowerCase().includes(searchTerm.toLowerCase())
  ).sort((a,b) => a.name.localeCompare(b.name));

  return (
    <div className="page-container">
        <h1 className="page-header">Clientes</h1>
        <div className="search-bar-container" style={{ margin: '0 0 1rem 0'}}>
            <input
                type="text"
                placeholder="Buscar cliente..."
                className="search-input"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
            />
        </div>
      
        {filteredCustomers.length > 0 ? (
            <div className="list-container">
                {filteredCustomers.map(customer => (
                    <div key={customer.id} className="list-item" onClick={() => onSelectCustomer(customer.id)}>
                         <div className="list-item-avatar">
                            {customer.photo ? (
                                <img src={customer.photo} alt={customer.name} className="list-item-photo"/>
                            ) : (
                                <div className="list-item-placeholder">{customer.name.charAt(0)}</div>
                            )}
                        </div>
                        <div className="item-info">
                            <h3>{customer.name}</h3>
                            <p>{customer.phone || 'Sem telefone'}</p>
                        </div>
                    </div>
                ))}
            </div>
        ) : (
             <div className="card empty-state">
                <h3>Nenhum cliente encontrado.</h3>
                <p>Adicione um novo cliente na tela de Início, em "Cadastros".</p>
            </div>
        )}
    </div>
  );
};


const CustomerDetail: React.FC<{
    customer: Customer,
    payments: Payment[],
    sales: Sale[],
    onBack: () => void,
    onDeleteCustomer: (id: string) => void,
    onAddSale: () => void,
    onTogglePayment: (id: string) => void,
    onSelectPayment: (payment: Payment) => void,
    onEditCustomer: () => void,
    onGenerateReceipt: (paymentId: string) => void;
}> = ({ customer, payments, sales, onBack, onDeleteCustomer, onAddSale, onTogglePayment, onSelectPayment, onEditCustomer, onGenerateReceipt }) => {
    
    const { outstandingBalance, totalPaid, totalPurchased } = useMemo(() => {
        const customerPayments = payments.filter(p => p.customerId === customer.id);
        const outstandingBalance = customerPayments.filter(p => !p.paid).reduce((sum, p) => sum + p.amount, 0);
        const totalPaid = customerPayments.filter(p => p.paid).reduce((sum, p) => sum + p.amount, 0);
        const totalPurchased = sales.filter(s => s.customerId === customer.id).reduce((sum, s) => sum + s.totalAmount, 0);
        return { outstandingBalance, totalPaid, totalPurchased };
    }, [customer.id, payments, sales]);
    
    const customerPayments = useMemo(() => payments
        .filter(p => p.customerId === customer.id)
        .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime())
        .sort((a,b) => (a.paid === b.paid) ? 0 : a.paid ? 1 : -1), // Unpaid first
        [payments, customer.id]
    );

    const handleDelete = () => {
        onDeleteCustomer(customer.id);
    };
    
    const handleSendOutstandingBalance = () => {
        const message = generateOutstandingBalanceMessage(customer, payments.filter(p => p.customerId === customer.id), outstandingBalance);
        const whatsappUrl = `https://wa.me/${formatPhoneNumberForWhatsApp(customer.phone)}?text=${encodeURIComponent(message)}`;
        window.open(whatsappUrl, '_blank');
    };

    return (
        <div>
            <button onClick={onBack} className="back-button">
                <span className="material-symbols-outlined">arrow_back</span>
                Voltar
            </button>
            <div className="card">
                <div className="customer-detail-header">
                     <div className="list-item-avatar large">
                        {customer.photo ? (
                            <img src={customer.photo} alt={customer.name} className="list-item-photo"/>
                        ) : (
                            <div className="list-item-placeholder">{customer.name.charAt(0)}</div>
                        )}
                    </div>
                    <div className="customer-detail-info">
                        <h2 className="section-title">{customer.name}</h2>
                        <p>{customer.phone}</p>
                        <p>{customer.address}</p>
                    </div>
                </div>

                <div className="customer-financial-summary">
                    <div className="summary-item">
                        <h3 className={outstandingBalance > 0 ? "balance-positive" : "balance-zero"}>{formatCurrency(outstandingBalance)}</h3>
                        <p>Saldo Devedor</p>
                    </div>
                    <div className="summary-item">
                        <h3>{formatCurrency(totalPaid)}</h3>
                        <p>Total Pago</p>
                    </div>
                     <div className="summary-item">
                        <h3>{formatCurrency(totalPurchased)}</h3>
                        <p>Total em Compras</p>
                    </div>
                </div>
            </div>

            <div className="customer-actions">
                <button onClick={onAddSale} className="btn btn-primary">Fazer Nova Venda</button>
                <button onClick={handleSendOutstandingBalance} className="btn btn-success">
                    <span className="material-symbols-outlined" style={{verticalAlign: 'middle', marginRight: '8px'}}>sms</span>
                    Enviar Cobrança
                </button>
                <button onClick={onEditCustomer} className="btn btn-secondary">Editar Cliente</button>
                <button onClick={handleDelete} className="btn btn-danger">Excluir Cliente</button>
            </div>


            <div className="card">
                <h2 className="section-title">Histórico de Parcelas</h2>
                {customerPayments.length > 0 ? (
                    <div className="list-container">
                        {customerPayments.map(p => (
                             <PaymentItem 
                                key={p.id} 
                                payment={p} 
                                onSelect={onSelectPayment} 
                                isOverdue={!p.paid && new Date(p.dueDate) < new Date()}
                                onTogglePaid={onTogglePayment}
                                onGenerateReceipt={onGenerateReceipt}
                            />
                        ))}
                    </div>
                ) : (
                    <div className="empty-state">
                        <p>Nenhuma venda registrada para este cliente.</p>
                    </div>
                )}
            </div>
        </div>
    );
};


const PaymentItem: React.FC<{
    payment: Payment & { customerName?: string }, 
    onSelect: (payment: Payment) => void, 
    isOverdue?: boolean,
    onTogglePaid?: (paymentId: string) => void,
    onGenerateReceipt?: (paymentId: string) => void
}> = ({ payment, onSelect, isOverdue, onTogglePaid, onGenerateReceipt }) => {
    
    const handleCheckboxClick = (e: React.MouseEvent<HTMLInputElement>) => {
        e.stopPropagation(); // Prevent the item click when clicking the checkbox
        if(onTogglePaid) {
            onTogglePaid(payment.id);
        }
    };
    
    const today = new Date();
    today.setHours(0,0,0,0);
    const dueDate = new Date(payment.dueDate);
    const isActuallyOverdue = dueDate < today && !payment.paid;
    
    let statusClass = 'status-pending';
    let statusText = 'Pendente';
    
    if (payment.paid) {
        statusClass = 'status-paid';
        statusText = 'Pago';
    } else if (isActuallyOverdue) {
        statusClass = 'status-overdue';
        statusText = 'Atrasado';
    }

    return (
        <div className={`list-item ${payment.paid ? 'paid' : ''}`} onClick={() => onSelect(payment)} style={{opacity: payment.paid ? 0.6 : 1}}>
             {onTogglePaid && (
                 <input 
                    type="checkbox" 
                    checked={payment.paid} 
                    onClick={handleCheckboxClick}
                    onChange={() => {}}
                    style={{width: '20px', height: '20px', flexShrink: 0}}
                />
            )}
            <div className="item-info">
                <h3>{payment.customerName || `Parcela ${payment.installmentNumber}`}</h3>
                <p>Vencimento: {formatDate(payment.dueDate)}</p>
            </div>
            <div className="item-actions">
                <div>
                    <div className={`amount ${isActuallyOverdue ? 'amount-overdue' : ''}`}>{formatCurrency(payment.amount)}</div>
                    <span className={`status ${statusClass}`}>{statusText}</span>
                </div>
                {payment.paid && onGenerateReceipt && (
                    <button
                        onClick={(e) => { e.stopPropagation(); onGenerateReceipt(payment.id); }}
                        className="btn-icon-action"
                        aria-label="Gerar Recibo PDF"
                        title="Gerar Recibo PDF"
                    >
                        <span className="material-symbols-outlined">receipt_long</span>
                    </button>
                )}
            </div>
        </div>
    );
}

const ProductList: React.FC<{ products: Product[], onEdit: (product: Product) => void, onDelete: (id: string) => void }> = ({ products, onEdit, onDelete }) => {
    const [searchTerm, setSearchTerm] = useState('');

    const filteredProducts = products.filter(p =>
        p.name.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="card">
            <h2 className="section-title">Produtos Cadastrados</h2>
             <div className="search-bar-container" style={{ margin: '0 0 1.5rem 0'}}>
                <input
                    type="text"
                    placeholder="Buscar produto..."
                    className="search-input"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                />
            </div>
            {filteredProducts.length > 0 ? (
                <div className="list-container">
                    {filteredProducts.map(product => (
                        <div key={product.id} className="list-item">
                            <div className="list-item-avatar">
                                {product.photo ? (
                                    <img src={product.photo} alt={product.name} className="list-item-photo product-photo"/>
                                ) : (
                                    <div className="list-item-placeholder">{product.name.charAt(0)}</div>
                                )}
                            </div>
                            <div className="item-info">
                                <h3>{product.name}</h3>
                                <p>{formatCurrency(product.price)}</p>
                            </div>
                            <div className="item-actions" style={{display: 'flex', gap: '0.5rem'}}>
                                <button onClick={() => onDelete(product.id)} className="btn btn-danger" style={{padding: '0.5rem'}}>
                                     <span className="material-symbols-outlined">delete</span>
                                </button>
                                 <button onClick={() => onEdit(product)} className="btn btn-secondary" style={{padding: '0.5rem'}}>
                                     <span className="material-symbols-outlined">edit</span>
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <div className="empty-state">
                    <p>Nenhum produto encontrado.</p>
                </div>
            )}
        </div>
    );
};

const ProductCatalog: React.FC<{ 
    products: Product[];
    onAddProduct: () => void;
    onEditProduct: (product: Product) => void;
    onDeleteProduct: (id: string) => void;
    onShareProduct: (product: Product) => void;
}> = ({ products, onAddProduct, onEditProduct, onDeleteProduct, onShareProduct }) => {
    return (
        <div className="product-catalog-container">
            <h1 className="page-header" style={{padding: '1rem 1rem 0 1rem'}}>Catálogo</h1>
            {products.length > 0 ? (
                <div className="product-catalog-grid">
                    {products.map(product => (
                        <div key={product.id} className="product-card">
                            <div className="product-card-image-container">
                                {product.photo ? (
                                    <img src={product.photo} alt={product.name} className="product-card-image" />
                                ) : (
                                    <div className="product-card-image-placeholder">
                                        <span className="material-symbols-outlined">inventory_2</span>
                                    </div>
                                )}
                            </div>
                            <div className="product-card-info">
                                <h3>{product.name}</h3>
                                <p className="product-card-price">{formatCurrency(product.price)}</p>
                            </div>
                            <div className="product-card-actions">
                                <button onClick={() => onShareProduct(product)} title="Compartilhar">
                                    <span className="material-symbols-outlined">share</span>
                                </button>
                                <button onClick={() => onEditProduct(product)} title="Editar">
                                    <span className="material-symbols-outlined">edit</span>
                                </button>
                                <button onClick={() => onDeleteProduct(product.id)} title="Excluir">
                                    <span className="material-symbols-outlined">delete</span>
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <div className="card empty-state">
                    <h3>Nenhum produto no catálogo.</h3>
                    <p>Clique no botão '+' para adicionar seu primeiro produto.</p>
                </div>
            )}
            <button className="fab" onClick={onAddProduct} title="Adicionar Novo Produto">
                <span className="material-symbols-outlined">add</span>
            </button>
        </div>
    );
};


const ConfirmationDialog: React.FC<{
    title: string;
    message: string;
    confirmText: string;
    cancelText: string;
    onConfirm: () => void;
    onCancel: () => void;
}> = ({ title, message, confirmText, cancelText, onConfirm, onCancel }) => {
    return (
        <div className="confirmation-dialog">
            <h2>{title}</h2>
            <p dangerouslySetInnerHTML={{ __html: message }} />
            <div className="form-actions">
                <button onClick={onCancel} className="btn btn-secondary">{cancelText}</button>
                <button onClick={onConfirm} className="btn btn-danger">{confirmText}</button>
            </div>
        </div>
    );
};


const Registrations: React.FC<{onAddCustomer: () => void, onAddProduct: () => void, onManageProducts: () => void}> = ({onAddCustomer, onAddProduct, onManageProducts}) => {
    return (
        <div className="registration-menu">
             <h2>Cadastros</h2>
            <div className="menu-card" onClick={onAddCustomer}>
                <h3>Novo Cliente</h3>
                <p>Cadastre um novo cliente para iniciar uma venda.</p>
            </div>
             <div className="menu-card" onClick={onAddProduct}>
                <h3>Novo Produto</h3>
                <p>Adicione um novo produto ou serviço ao seu catálogo.</p>
            </div>
            <div className="menu-card full-width" onClick={onManageProducts}>
                <h3>Gerenciar Produtos</h3>
                <p>Edite ou remova produtos existentes.</p>
            </div>
        </div>
    )
}

const Reports: React.FC<{payments: (Payment & { customerName?: string })[], sales: (Sale & { customerName?: string })[]}> = ({ payments, sales }) => {
    const today = new Date();
    const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().split('T')[0];
    const lastDayOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).toISOString().split('T')[0];

    const [startDate, setStartDate] = useState(firstDayOfMonth);
    const [endDate, setEndDate] = useState(lastDayOfMonth);
    const [filteredData, setFilteredData] = useState<{
        totalSold: number;
        totalReceived: number;
        salesCount: number;
        paymentsCount: number;
        sales: (Sale & { customerName?: string })[];
        payments: (Payment & { customerName?: string })[];
    } | null>(null);

    const handleFilter = () => {
        const start = new Date(startDate + 'T00:00:00');
        const end = new Date(endDate + 'T23:59:59');

        const salesInRange = sales.filter(s => {
            const saleDate = new Date(s.saleDate);
            return saleDate >= start && saleDate <= end;
        });

        const paymentsInRange = payments.filter(p => {
            if (!p.paid || !p.paymentDate) return false;
            const paymentDate = new Date(p.paymentDate);
            return paymentDate >= start && paymentDate <= end;
        });

        const totalSold = salesInRange.reduce((sum, s) => sum + s.totalAmount, 0);
        const totalReceived = paymentsInRange.reduce((sum, p) => sum + p.amount, 0);

        setFilteredData({
            totalSold,
            totalReceived,
            salesCount: salesInRange.length,
            paymentsCount: paymentsInRange.length,
            sales: salesInRange,
            payments: paymentsInRange
        });
    };

    useEffect(() => {
        handleFilter(); // Initial filter for the current month
    }, [payments, sales]);


    return (
        <div className="page-container">
            <h1 className="page-header">Relatórios</h1>
            <div className="card">
                <div className="report-filters">
                    <div className="form-group">
                        <label htmlFor="startDate">Data Início</label>
                        <input id="startDate" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
                    </div>
                     <div className="form-group">
                        <label htmlFor="endDate">Data Fim</label>
                        <input id="endDate" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} />
                    </div>
                    <button onClick={handleFilter} className="btn btn-primary">Filtrar</button>
                </div>

                {filteredData && (
                    <div className="report-results">
                        <div className="report-summary dashboard-summary">
                             <div className="summary-item">
                                <h2>{formatCurrency(filteredData.totalSold)}</h2>
                                <p>Total Vendido</p>
                            </div>
                            <div className="summary-item">
                                <h2 style={{color: 'var(--success-color)'}}>{formatCurrency(filteredData.totalReceived)}</h2>
                                <p>Total Recebido</p>
                            </div>
                        </div>

                        <div className="report-section">
                            <h3 className="section-title report-section-title">Vendas ({filteredData.salesCount})</h3>
                            {filteredData.sales.length > 0 ? (
                                 <div className="list-container">
                                    {filteredData.sales.map(s => (
                                        <div key={s.id} className="list-item">
                                            <div className="item-info">
                                                <h3>{s.items ? s.items.map(i => `${i.quantity}x ${i.name}`).join(', ') : s.product}</h3>
                                                <p>{s.customerName} - {formatDate(s.saleDate)}</p>
                                            </div>
                                            <div className="item-actions">
                                                <div className="amount">{formatCurrency(s.totalAmount)}</div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : <p className="empty-state">Nenhuma venda no período.</p>}
                        </div>
                        
                         <div className="report-section">
                            <h3 className="section-title report-section-title">Recebimentos ({filteredData.paymentsCount})</h3>
                            {filteredData.payments.length > 0 ? (
                                 <div className="list-container">
                                    {filteredData.payments.map(p => (
                                        <div key={p.id} className="list-item">
                                            <div className="item-info">
                                                <h3>{`Parcela ${p.installmentNumber}`}</h3>
                                                <p>{p.customerName} - Pago em {p.paymentDate ? formatDate(p.paymentDate) : ''}</p>
                                            </div>
                                            <div className="item-actions">
                                                <div className="amount">{formatCurrency(p.amount)}</div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : <p className="empty-state">Nenhum recebimento no período.</p>}
                        </div>

                    </div>
                )}
            </div>
        </div>
    );
}

const Customize: React.FC<{ theme: Theme, onThemeChange: (newTheme: Theme) => void, onReset: () => void, customBanner: string | null, onBannerChange: (base64: string) => void }> = ({ theme, onThemeChange, onReset, customBanner, onBannerChange }) => {
    
    const [localTheme, setLocalTheme] = useState(theme);

    useEffect(() => {
        setLocalTheme(theme);
    }, [theme]);

    const handleColorChange = (key: keyof Theme, value: string) => {
        const newTheme = {...localTheme, [key]: value};
        setLocalTheme(newTheme);
        onThemeChange(newTheme);
    };

    const handleBannerUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            handleFileRead(e.target.files[0], onBannerChange);
        }
    };

    const PreviewItem: React.FC<{ title: string; color: string; style?: React.CSSProperties; children?: React.ReactNode; }> = ({ title, color, style, children }) => (
        <div className="preview-item" style={style}>
            <h4 style={{ borderBottom: `2px solid ${color}` }}>{title}</h4>
            {children}
        </div>
    );

    return (
        <div className="card">
            <h2 className="section-title">Personalizar Aparência</h2>
            <div className="customize-section">
                <h3>Cores Principais</h3>
                <div className="color-picker-group">
                    <label htmlFor="primaryColor">Cor Primária</label>
                    <div className="color-input-wrapper">
                        <span>{localTheme.primaryColor}</span>
                        <input id="primaryColor" type="color" value={localTheme.primaryColor} onChange={(e) => handleColorChange('primaryColor', e.target.value)} />
                    </div>
                </div>
                 <div className="color-picker-group">
                    <label htmlFor="secondaryColor">Cor Secundária</label>
                     <div className="color-input-wrapper">
                        <span>{localTheme.secondaryColor}</span>
                        <input id="secondaryColor" type="color" value={localTheme.secondaryColor} onChange={(e) => handleColorChange('secondaryColor', e.target.value)} />
                    </div>
                </div>
                 <div className="color-picker-group">
                    <label htmlFor="backgroundColor">Cor de Fundo</label>
                     <div className="color-input-wrapper">
                         <span>{localTheme.backgroundColor}</span>
                        <input id="backgroundColor" type="color" value={localTheme.backgroundColor} onChange={(e) => handleColorChange('backgroundColor', e.target.value)} />
                    </div>
                </div>
            </div>
             <div className="customize-section">
                <h3>Banner da Tela Inicial</h3>
                <div className="banner-preview-container">
                    {customBanner && <img src={customBanner} alt="Banner atual" className="banner-preview" />}
                     <label htmlFor="banner-upload" className="btn btn-secondary">
                        {customBanner ? 'Trocar Banner' : 'Carregar Banner'}
                    </label>
                    <input id="banner-upload" type="file" accept="image/*" onChange={handleBannerUpload} style={{ display: 'none' }}/>
                </div>
            </div>
             <div className="customize-section">
                <h3>Pré-visualização de Cores</h3>
                <div className="theme-preview" style={{ backgroundColor: localTheme.backgroundColor }}>
                    <PreviewItem title="Título Primário" color={localTheme.primaryColor}>
                         <button className="btn" style={{ backgroundColor: localTheme.primaryColor, color: '#fff' }}>Botão</button>
                    </PreviewItem>
                    <PreviewItem title="Texto Secundário" color={localTheme.secondaryColor} style={{color: localTheme.secondaryColor}}>
                        <p>Este é um parágrafo de exemplo.</p>
                    </PreviewItem>
                </div>
            </div>
            <div className="form-actions">
                <button onClick={onReset} className="btn btn-secondary">Redefinir Padrão</button>
            </div>
        </div>
    );
};

const DatabaseManagement: React.FC<{
    allData: { customers: Customer[], products: Product[], sales: Sale[], payments: Payment[], theme: Theme, customBanner: string | null },
    onLoadData: (data: any) => void,
    onImportData: (type: 'customers' | 'products', data: any[]) => void
}> = ({ allData, onLoadData, onImportData }) => {

    const handleSave = () => {
        const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(allData, null, 2))}`;
        const link = document.createElement("a");
        link.href = jsonString;
        link.download = `backup_gestor_vendas_${new Date().toISOString().split('T')[0]}.json`;
        link.click();
    };

    const handleLoad = (e: React.ChangeEvent<HTMLInputElement>) => {
        const fileInput = e.target;
        const file = fileInput.files?.[0];

        if (!file) {
            fileInput.value = '';
            return;
        }

        const reader = new FileReader();

        reader.onload = (event) => {
            try {
                const text = event.target?.result;
                if (typeof text !== 'string') {
                    throw new Error("Falha ao ler o conteúdo do arquivo.");
                }
                const data = JSON.parse(text);

                if (!data || typeof data !== 'object' || !Array.isArray(data.customers) || !Array.isArray(data.products) || !Array.isArray(data.sales) || !Array.isArray(data.payments)) {
                     throw new Error("Arquivo inválido ou corrompido. O formato dos dados não é o esperado.");
                }

                if (window.confirm("Tem certeza que deseja carregar este arquivo? Todos os dados atuais serão substituídos.")) {
                    onLoadData(data);
                    alert("Dados carregados com sucesso!");
                }
            } catch (err: any) {
                console.error("Erro ao processar o arquivo de backup:", err);
                alert(`Erro ao carregar o arquivo: ${err.message}`);
            } finally {
                fileInput.value = '';
            }
        };

        reader.onerror = () => {
            console.error("Erro de FileReader:", reader.error);
            alert("Ocorreu um erro ao tentar ler o arquivo.");
            fileInput.value = '';
        };

        reader.readAsText(file);
    };

    const handleImport = (e: React.ChangeEvent<HTMLInputElement>, type: 'customers' | 'products') => {
        const fileInput = e.target;
        const file = fileInput.files?.[0];

        if (!file) {
            fileInput.value = '';
            return;
        }

        const reader = new FileReader();

        reader.onload = (event) => {
            try {
                const text = event.target?.result;
                if (typeof text !== 'string') throw new Error("Falha ao ler o arquivo.");

                const lines = text.trim().replace(/\r\n/g, '\n').split('\n');
                if (lines.length < 2) throw new Error("Arquivo CSV vazio ou sem dados.");

                const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
                const requiredHeaders = type === 'customers' ? ['name'] : ['name', 'price'];

                for (const header of requiredHeaders) {
                    if (!headers.includes(header)) {
                        throw new Error(`Cabeçalho obrigatório "${header}" não encontrado no arquivo CSV.`);
                    }
                }

                const data = [];
                for (let i = 1; i < lines.length; i++) {
                    const values = lines[i].split(',');
                    const obj: { [key: string]: any } = {};
                    headers.forEach((header, index) => {
                        obj[header] = values[index] ? values[index].trim() : '';
                    });
                    data.push(obj);
                }

                let importedCount = 0;
                let skippedCount = 0;
                const validatedData: any[] = [];

                if (type === 'customers') {
                    for (const item of data) {
                        if (item.name) {
                            validatedData.push({
                                name: item.name,
                                address: item.address || '',
                                phone: item.phone || '',
                            });
                            importedCount++;
                        } else {
                            skippedCount++;
                        }
                    }
                } else { // products
                     for (const item of data) {
                        const price = parseFloat(item.price);
                        if (item.name && !isNaN(price) && price > 0) {
                            validatedData.push({
                                name: item.name,
                                price: price,
                            });
                            importedCount++;
                        } else {
                            skippedCount++;
                        }
                    }
                }
                
                if (importedCount === 0) {
                    throw new Error("Nenhum item válido encontrado para importação. Verifique o formato do arquivo e os dados.");
                }

                onImportData(type, validatedData);
                let message = `${importedCount} ${type === 'customers' ? 'clientes' : 'produtos'} lidos do arquivo com sucesso.`;
                if (skippedCount > 0) {
                    message += `\n${skippedCount} linhas foram ignoradas por dados inválidos ou ausentes.`;
                }
                alert(message);

            } catch (err: any) {
                alert(`Erro ao importar: ${err.message}`);
            } finally {
                fileInput.value = '';
            }
        };

        reader.onerror = () => {
            alert("Ocorreu um erro ao tentar ler o arquivo.");
            fileInput.value = '';
        };

        reader.readAsText(file, 'UTF-8');
    };

    const exportToCsv = (filename: string, data: any[]) => {
        if (data.length === 0) {
            const dataType = filename.split('_')[0];
            alert(`Não há dados de ${dataType} para exportar.`);
            return;
        }

        const headers = Object.keys(data[0]);
        
        const escapeCsvField = (field: any) => {
            if (field === null || field === undefined) return '';
            const stringField = String(field);
            if (/[",\n\r]/.test(stringField)) {
                return `"${stringField.replace(/"/g, '""')}"`;
            }
            return stringField;
        };

        const csvRows = [headers.join(',')];

        for (const row of data) {
            const values = headers.map(header => {
                if (header === 'photo' && row[header]) {
                    return '[image_data]';
                }
                return escapeCsvField(row[header]);
            });
            csvRows.push(values.join(','));
        }

        const csvString = csvRows.join('\r\n');
        const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement("a");
        const url = URL.createObjectURL(blob);
        link.setAttribute("href", url);
        link.setAttribute("download", filename);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    return (
        <div className="card">
            <h2 className="section-title">Banco de Dados</h2>
            <div className="customize-section">
                <h3>Cópia de Segurança (JSON)</h3>
                <p>Salve todos os dados do aplicativo (clientes, vendas, configurações, etc.) em um único arquivo. Use este arquivo para restaurar seus dados mais tarde.</p>
                <div className="form-actions" style={{justifyContent: 'flex-start'}}>
                    <button onClick={handleSave} className="btn btn-primary">Salvar Backup</button>
                </div>
            </div>
            <div className="customize-section">
                <h3>Carregar Cópia de Segurança (JSON)</h3>
                <p>Carregue dados de um arquivo de backup. <strong>Atenção:</strong> Isso substituirá todos os dados atuais no aplicativo.</p>
                 <div className="form-actions" style={{justifyContent: 'flex-start'}}>
                    <label htmlFor="load-backup-input" className="btn btn-secondary">
                        Carregar Backup
                    </label>
                    <input id="load-backup-input" type="file" accept=".json,application/json" onChange={handleLoad} style={{ display: 'none' }}/>
                </div>
            </div>
             <div className="customize-section">
                <h3>Exportar Dados (CSV)</h3>
                <p>Exporte seus dados em formato CSV, compatível com planilhas (Excel, Google Sheets). Cada botão fará o download de um arquivo separado.</p>
                 <div className="form-actions" style={{justifyContent: 'flex-start', flexWrap: 'wrap', gap: '0.5rem'}}>
                    <button onClick={() => exportToCsv(`clientes_${new Date().toISOString().split('T')[0]}.csv`, allData.customers)} className="btn btn-secondary">Exportar Clientes</button>
                    <button onClick={() => exportToCsv(`produtos_${new Date().toISOString().split('T')[0]}.csv`, allData.products)} className="btn btn-secondary">Exportar Produtos</button>
                    <button onClick={() => exportToCsv(`vendas_${new Date().toISOString().split('T')[0]}.csv`, allData.sales)} className="btn btn-secondary">Exportar Vendas</button>
                    <button onClick={() => exportToCsv(`pagamentos_${new Date().toISOString().split('T')[0]}.csv`, allData.payments)} className="btn btn-secondary">Exportar Pagamentos</button>
                </div>
            </div>
            <div className="customize-section">
                <h3>Importar Dados (CSV)</h3>
                <p>Importe múltiplos clientes ou produtos de uma vez usando um arquivo CSV. O arquivo deve ter um cabeçalho na primeira linha e ser um CSV simples (sem vírgulas dentro dos campos de texto).<br/>- <strong>Para Clientes:</strong> as colunas devem ser <code>name,address,phone</code>.<br/>- <strong>Para Produtos:</strong> as colunas devem ser <code>name,price</code>.</p>
                 <div className="form-actions" style={{justifyContent: 'flex-start', flexWrap: 'wrap', gap: '0.5rem'}}>
                    <label htmlFor="import-customers-csv" className="btn btn-secondary">Importar Clientes (CSV)</label>
                    <input id="import-customers-csv" type="file" accept=".csv,text/csv" onChange={(e) => handleImport(e, 'customers')} style={{ display: 'none' }}/>
                    <label htmlFor="import-products-csv" className="btn btn-secondary">Importar Produtos (CSV)</label>
                    <input id="import-products-csv" type="file" accept=".csv,text/csv" onChange={(e) => handleImport(e, 'products')} style={{ display: 'none' }}/>
                </div>
            </div>
        </div>
    );
};

const Schedule: React.FC<{
    payments: (Payment & { customerName: string; customerAddress?: string })[];
    onSelectPayment: (payment: Payment) => void;
    onTogglePayment: (paymentId: string) => void;
    onGenerateReceipt: (payment: Payment) => void;
}> = ({ payments, onSelectPayment, onTogglePayment, onGenerateReceipt }) => {
    const [selectedDate, setSelectedDate] = useState(new Date());

    const { overdue, forSelectedDate } = useMemo(() => {
        const unpaid = payments.filter(p => !p.paid);

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const overdue = payments
            .filter(p => !p.paid && new Date(p.dueDate) < today)
            .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());

        const forSelectedDate = payments.filter(p => {
            const dueDate = new Date(p.dueDate);
            return dueDate.getFullYear() === selectedDate.getFullYear() &&
                   dueDate.getMonth() === selectedDate.getMonth() &&
                   dueDate.getDate() === selectedDate.getDate();
        });

        return { overdue, forSelectedDate };
    }, [payments, selectedDate]);

    const changeDate = (days: number) => {
        setSelectedDate(current => {
            const newDate = new Date(current);
            newDate.setDate(newDate.getDate() + days);
            return newDate;
        });
    };

    const handleDateInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const dateString = e.target.value;
        if (dateString) {
            setSelectedDate(new Date(dateString + 'T00:00:00'));
        }
    };

    const ScheduleItemComponent: React.FC<{ 
        payment: Payment & { customerName: string; customerAddress?: string }, 
        type?: 'overdue' | 'today'
    }> = ({ payment, type }) => {
        return (
            <div className={`schedule-item ${type || ''}`}>
                 <div className="schedule-info">
                    <h3>{payment.customerName}</h3>
                    <p>Vencimento: {formatDate(payment.dueDate)}</p>
                </div>
                <div className="schedule-address">
                    <span className="material-symbols-outlined">location_on</span>
                    <span>{payment.customerAddress || 'Endereço não cadastrado'}</span>
                </div>
                <div className="schedule-amount-action">
                    <div className="schedule-amount">{formatCurrency(payment.amount)}</div>
                    <div className="schedule-button-wrapper">
                         {payment.paid && (
                            <button onClick={() => onGenerateReceipt(payment)} className="btn-schedule-action" aria-label="Gerar Recibo" title="Gerar Recibo">
                                <span className="material-symbols-outlined">receipt_long</span>
                            </button>
                         )}
                        <button onClick={() => onTogglePayment(payment.id)} className="btn-schedule-action" aria-label={payment.paid ? "Estornar Parcela" : "Quitar Parcela"} title={payment.paid ? "Estornar Parcela" : "Quitar Parcela"}>
                            <span className="material-symbols-outlined">{payment.paid ? 'history' : 'price_check'}</span>
                        </button>
                        <button onClick={() => onSelectPayment(payment)} className="btn-schedule-action" aria-label="Editar Parcela" title="Editar Parcela">
                            <span className="material-symbols-outlined">edit</span>
                        </button>
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div className="page-container">
            <h1 className="page-header">Agenda de Cobrança</h1>
            <div className="card schedule-header">
                <button onClick={() => changeDate(-1)} className="date-nav-btn" aria-label="Dia anterior">
                    <span className="material-symbols-outlined">chevron_left</span> 
                </button>
                <div className="schedule-date-picker-container">
                    <input
                        type="date"
                        className="schedule-date-input"
                        value={toInputDate(selectedDate.toISOString())}
                        onChange={handleDateInputChange}
                    />
                    <button className="btn-today" onClick={() => setSelectedDate(new Date())}>Hoje</button>
                </div>
                <button onClick={() => changeDate(1)} className="date-nav-btn" aria-label="Próximo dia">
                    <span className="material-symbols-outlined">chevron_right</span>
                </button>
            </div>

            {overdue.length > 0 && (
                <div className="schedule-group">
                    <h2 className="schedule-group-title">Atrasadas ({overdue.length})</h2>
                    {overdue.map(p => <ScheduleItemComponent key={p.id} payment={p} type="overdue" />)}
                </div>
            )}

            <div className="schedule-group">
                <h2 className="schedule-group-title">Agendado para {selectedDate.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long' })}</h2>
                 {forSelectedDate.length > 0 ? (
                    forSelectedDate.map(p => <ScheduleItemComponent key={p.id} payment={p} type="today" />)
                ) : (
                    <div className="empty-state" style={{padding: '2rem 1rem', background: 'transparent', boxShadow: 'none'}}>
                        <p>Nenhuma cobrança para a data selecionada.</p>
                    </div>
                )}
            </div>
        </div>
    );
};

// --- Notification Components ---
const NotificationBell: React.FC<{
    notificationCount: number;
    onClick: () => void;
}> = ({ notificationCount, onClick }) => {
    return (
        <button className="icon-btn notification-bell" onClick={onClick} aria-label={`${notificationCount} notificações`}>
            <span className="material-symbols-outlined">notifications</span>
            {notificationCount > 0 && <span className="notification-badge">{notificationCount > 9 ? '9+' : notificationCount}</span>}
        </button>
    );
};

const NotificationList: React.FC<{
    notifications: Notification[];
    onClose: () => void;
    onNotificationClick: (customerId: string) => void;
}> = ({ notifications, onClose, onNotificationClick }) => {
    return (
        <div className="notification-list-overlay" onClick={onClose}>
            <div className="notification-list-container" onClick={(e) => e.stopPropagation()}>
                <div className="notification-list-header">
                    <h3>Notificações</h3>
                    <button onClick={onClose} className="btn-icon-action" style={{fontSize: '1.5rem', lineHeight: 1}}>&times;</button>
                </div>
                {notifications.length > 0 ? (
                    <div className="notifications-scrollable">
                        {notifications.map(notif => (
                            <div
                                key={notif.id}
                                className={`notification-item notification-${notif.type}`}
                                onClick={() => onNotificationClick(notif.customerId)}
                            >
                                <div className="notification-item-content">
                                    <strong>{notif.customerName}</strong>
                                    <p>{notif.message}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="empty-state-text">Nenhuma notificação nova.</p>
                )}
            </div>
        </div>
    );
};


// --- Main App Component ---
type View = 'DASHBOARD' | 'CUSTOMERS' | 'CUSTOMER_DETAIL' | 'CATALOG' | 'REPORTS' | 'AGENDA' | 'SETTINGS';
type ModalType = 'ADD_CUSTOMER' | 'ADD_PRODUCT' | 'ADD_SALE' | 'EDIT_INSTALLMENTS' | 'EDIT_PAYMENT' | 'MANAGE_PRODUCTS' | 'CONFIRM_PAYMENT' | 'EDIT_PRODUCT' | 'CONFIRM_DELETE_PRODUCT' | 'EDIT_CUSTOMER' | 'REGISTRATIONS' | 'CONFIRM_DELETE_CUSTOMER';

const BottomNav: React.FC<{
    currentView: View;
    onNavigate: (view: View) => void;
}> = ({ currentView, onNavigate }) => {
    
    const navItems = [
        { view: 'DASHBOARD', icon: 'home', label: 'Início' },
        { view: 'CUSTOMERS', icon: 'group', label: 'Clientes' },
        { view: 'CATALOG', icon: 'storefront', label: 'Catálogo' },
        { view: 'REPORTS', icon: 'bar_chart', label: 'Relatórios' },
        { view: 'SETTINGS', icon: 'settings', label: 'Ajustes' },
    ] as const;

    return (
        <nav className="bottom-nav">
            {navItems.map(item => (
                <button
                    key={item.view}
                    className={`nav-btn ${(currentView === item.view || (currentView === 'CUSTOMER_DETAIL' && item.view === 'CUSTOMERS')) ? 'active' : ''}`}
                    onClick={() => onNavigate(item.view)}
                    aria-label={item.label}
                >
                    <span className="material-symbols-outlined">{item.icon}</span>
                    <span>{item.label}</span>
                </button>
            ))}
        </nav>
    );
};


const App: React.FC = () => {
  const [customers, setCustomers] = useLocalStorage<Customer[]>('customers', []);
  const [products, setProducts] = useLocalStorage<Product[]>('products', []);
  const [sales, setSales] = useLocalStorage<Sale[]>('sales', []);
  const [payments, setPayments] = useLocalStorage<Payment[]>('payments', []);
  const defaultTheme: Theme = { primaryColor: '#00A651', secondaryColor: '#4a4a4a', backgroundColor: '#f0f2f5'};
  const [theme, setTheme] = useLocalStorage<Theme>('theme', defaultTheme);
  const [customBanner, setCustomBanner] = useLocalStorage<string | null>('customBanner', null);
  
  const [view, setView] = useState<View>('DASHBOARD');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null);
  const [modal, setModal] = useState<ModalType | null>(null);
  const [saleData, setSaleData] = useState<Omit<Sale, 'id'> | null>(null);
  const [productToEdit, setProductToEdit] = useState<Product | null>(null);
  const [productToDelete, setProductToDelete] = useState<string | null>(null);
  const [customerToEdit, setCustomerToEdit] = useState<Customer | null>(null);
  const [customerToDeleteId, setCustomerToDeleteId] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);

  useEffect(() => {
    document.documentElement.style.setProperty('--primary-color', theme.primaryColor);
    document.documentElement.style.setProperty('--primary-dark', darkenColor(theme.primaryColor, 15));
    document.documentElement.style.setProperty('--secondary-color', theme.secondaryColor);
    document.documentElement.style.setProperty('--background-color', theme.backgroundColor);
  }, [theme]);
  
   const handleResetTheme = () => {
        setTheme(defaultTheme);
   };

  const handleAddCustomer = (customerData: Omit<Customer, 'id'>) => {
    const newCustomer = { ...customerData, id: generateId() };
    setCustomers(prev => [...prev, newCustomer]);
    setModal(null);
    setView('CUSTOMERS');
    setSelectedCustomerId(newCustomer.id);
  };
  
  const handleEditCustomer = (customerData: Customer) => {
    setCustomers(prev => prev.map(c => c.id === customerData.id ? customerData : c));
    setModal(null);
    setCustomerToEdit(null);
  };

  const handleAddProduct = (productData: Omit<Product, 'id'>) => {
    setProducts(prev => [...prev, { ...productData, id: generateId() }].sort((a,b) => a.name.localeCompare(b.name)));
    setModal(null);
  };

  const handleEditProduct = (productData: Product) => {
      setProducts(prev => prev.map(p => p.id === productData.id ? productData : p).sort((a,b) => a.name.localeCompare(b.name)));
      setModal(null);
      setProductToEdit(null);
  };

  const handleDeleteProduct = (id: string) => {
      setProducts(prev => prev.filter(p => p.id !== id));
      setSales(prevSales => {
          const updatedSales = prevSales.map(sale => {
              if (sale.items) {
                  const itemsUpdated = sale.items.some(item => item.productId === id);
                  if (itemsUpdated) {
                      const newItems = sale.items.map(item => {
                           if (item.productId === id) {
                              return { ...item, name: `${item.name} (Excluído)`, productId: '' };
                          }
                          return item;
                      });
                      return { ...sale, items: newItems };
                  }
              } else if (sale.productId === id) {
                  return { ...sale, product: `${sale.product} (Excluído)`, productId: '' };
              }
              return sale;
          });
          return updatedSales;
      });
      setModal(null);
      setProductToDelete(null);
  }

  const handleAddSale = (data: Omit<Sale, 'id'>) => {
    setSaleData(data);
    setModal('EDIT_INSTALLMENTS');
  };
  
  const handleShareProduct = async (product: Product) => {
    const text = `Confira este produto:\n*${product.name}* - ${formatCurrency(product.price)}`;
    
    if (navigator.share && product.photo) {
        try {
            const response = await fetch(product.photo);
            const blob = await response.blob();
            const fileExtension = blob.type.split('/')[1] || 'png';
            const fileName = `produto.${fileExtension}`;
            const file = new File([blob], fileName, { type: blob.type });

            if (navigator.canShare && navigator.canShare({ files: [file] })) {
                await navigator.share({
                    title: product.name,
                    text: text,
                    files: [file],
                });
            } else {
                 throw new Error("Sharing files is not supported.");
            }
        } catch (error) {
            console.error('Erro ao compartilhar com imagem, usando fallback:', error);
            const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
            window.open(whatsappUrl, '_blank');
        }
    } else {
         const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
         window.open(whatsappUrl, '_blank');
    }
};

  const handleSaveSaleAndPayments = (newPayments: Omit<Payment, 'id' | 'saleId'>[]) => {
    if (!saleData) return;
    const newSale = { ...saleData, id: generateId() };
    const paymentsToAdd = newPayments.map(p => ({ ...p, id: generateId(), saleId: newSale.id }));
    
    setSales(prev => [...prev, newSale]);
    setPayments(prev => [...prev, ...paymentsToAdd]);

    const customer = customers.find(c => c.id === newSale.customerId);
    if (customer && customer.phone) {
        const message = generateWhatsAppMessage(customer, newSale, paymentsToAdd);
        const whatsappUrl = `https://wa.me/${formatPhoneNumberForWhatsApp(customer.phone)}?text=${encodeURIComponent(message)}`;
        window.open(whatsappUrl, '_blank');
    }

    setSaleData(null);
    setModal(null);
    setView('CUSTOMER_DETAIL');
  };

  const handleSelectCustomer = (id: string) => {
    setSelectedCustomerId(id);
    setView('CUSTOMER_DETAIL');
  };
  
  const handleRequestDeleteCustomer = (id: string) => {
    setCustomerToDeleteId(id);
    setModal('CONFIRM_DELETE_CUSTOMER');
  };

  const handleConfirmDeleteCustomer = () => {
    if (!customerToDeleteId) return;
    setCustomers(prev => prev.filter(c => c.id !== customerToDeleteId));
    setSales(prev => prev.filter(s => s.customerId !== customerToDeleteId));
    setPayments(prev => prev.filter(p => p.customerId !== customerToDeleteId));
    setView('CUSTOMERS');
    setSelectedCustomerId(null);
    setCustomerToDeleteId(null);
    setModal(null);
  };

  const handleTogglePayment = (paymentId: string) => {
      const payment = payments.find(p => p.id === paymentId);
      if (!payment) return;

      if(payment.paid) { // If un-paying
          setPayments(prev => prev.map(p => p.id === paymentId ? { ...p, paid: false, paymentDate: null } : p));
      } else { // If paying
          setSelectedPayment(payment);
          setModal('CONFIRM_PAYMENT');
      }
  };

  const handleConfirmPayment = () => {
      if(!selectedPayment) return;
      
      const updatedPayments = payments.map(p => p.id === selectedPayment.id ? { ...p, paid: true, paymentDate: new Date().toISOString() } : p)
      setPayments(updatedPayments);
      
      const customer = customers.find(c => c.id === selectedPayment.customerId);
      const outstandingBalanceAfter = updatedPayments
        .filter(p => p.customerId === selectedPayment.customerId && !p.paid)
        .reduce((sum, p) => sum + p.amount, 0);

      if(customer && customer.phone) {
          const message = generatePaymentReceiptMessage(customer, {...selectedPayment, paid: true, paymentDate: new Date().toISOString()}, outstandingBalanceAfter);
          const whatsappUrl = `https://wa.me/${formatPhoneNumberForWhatsApp(customer.phone)}?text=${encodeURIComponent(message)}`;
          window.open(whatsappUrl, '_blank');
      }

      setModal(null);
      setSelectedPayment(null);
  };

  const handleSelectPayment = (payment: Payment) => {
      setSelectedPayment(payment);
      setModal('EDIT_PAYMENT');
  };
  
  const handleSavePaymentEdit = (paymentId: string, newDueDate: string, newAmount: number) => {
      const paymentToEdit = payments.find(p => p.id === paymentId);
      if (!paymentToEdit) return;
      
      const difference = paymentToEdit.amount - newAmount;

      if (Math.abs(difference) < 0.01 && newDueDate === paymentToEdit.dueDate) {
          setModal(null);
          setSelectedPayment(null);
          return;
      }
      
      const allInstallmentsForSale = payments
          .filter(p => p.saleId === paymentToEdit.saleId)
          .sort((a, b) => a.installmentNumber - b.installmentNumber);

      const nextUnpaidInstallment = allInstallmentsForSale.find(
          p => p.installmentNumber > paymentToEdit.installmentNumber && !p.paid
      );

      if (nextUnpaidInstallment) {
          setPayments(prev => prev.map(p => {
              if (p.id === paymentId) {
                  return { ...p, amount: newAmount, dueDate: newDueDate };
              }
              if (p.id === nextUnpaidInstallment.id) {
                  return { ...p, amount: p.amount + difference };
              }
              return p;
          }));
      } else {
          const originalSale = sales.find(s => s.id === paymentToEdit.saleId);
          if (originalSale) {
              setSales(prev => prev.map(s => 
                  s.id === originalSale.id 
                      ? { ...s, totalAmount: s.totalAmount - difference } 
                      : s
              ));
          }
           setPayments(prev => prev.map(p => 
              p.id === paymentId 
                  ? { ...p, amount: newAmount, dueDate: newDueDate } 
                  : p
          ));
      }

      setModal(null);
      setSelectedPayment(null);
  };

  const handleGenerateReceipt = (payment: Payment) => {
      const customer = customers.find(c => c.id === payment.customerId);
      if (customer) {
          generatePaymentReceiptPDF(customer, payment);
      } else {
          alert("Cliente não encontrado para gerar o recibo.");
      }
  };
  
  const handleLoadData = (data: any) => {
    setCustomers(data.customers || []);
    setProducts(data.products || []);
    setSales(data.sales || []);
    setPayments(data.payments || []);
    setTheme(data.theme || defaultTheme);
    setCustomBanner(data.customBanner || null);
  };

  const handleImportData = (type: 'customers' | 'products', data: any[]) => {
    if (type === 'customers') {
        const newCustomers: Customer[] = [];
        let skippedCount = 0;
        const existingNames = new Set(customers.map(c => c.name.toLowerCase()));

        for (const item of data) {
            if (!existingNames.has(item.name.toLowerCase())) {
                 newCustomers.push({
                    ...item,
                    id: generateId(),
                    photo: undefined
                });
                existingNames.add(item.name.toLowerCase());
            } else {
                skippedCount++;
            }
        }
        if (newCustomers.length > 0) {
            setCustomers(prev => [...prev, ...newCustomers]);
        }
        if (skippedCount > 0) {
            alert(`${skippedCount} clientes foram ignorados pois já existem clientes com o mesmo nome.`);
        }
    } else { // products
        const newProducts: Product[] = [];
        let skippedCount = 0;
        const existingNames = new Set(products.map(p => p.name.toLowerCase()));

        for (const item of data) {
            if (!existingNames.has(item.name.toLowerCase())) {
                newProducts.push({
                    ...item,
                    id: generateId(),
                    photo: undefined
                });
                existingNames.add(item.name.toLowerCase());
            } else {
                skippedCount++;
            }
        }
        if (newProducts.length > 0) {
            setProducts(prev => [...prev, ...newProducts].sort((a,b) => a.name.localeCompare(b.name)));
        }
        if (skippedCount > 0) {
            alert(`${skippedCount} produtos foram ignorados pois já existem produtos com o mesmo nome.`);
        }
    }
  };


  const selectedCustomer = customers.find(c => c.id === selectedCustomerId);

  const paymentsWithCustomerNames = useMemo(() => {
    return payments.map(p => {
        const customer = customers.find(c => c.id === p.customerId);
        return { ...p, customerName: customer?.name || 'Cliente não encontrado', customerAddress: customer?.address };
    });
  }, [payments, customers]);
  
  const salesWithCustomerNames = useMemo(() => {
    return sales.map(s => {
        const customer = customers.find(c => c.id === s.customerId);
        return { ...s, customerName: customer?.name || 'Cliente não encontrado' };
    });
  }, [sales, customers]);

    useEffect(() => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const sevenDaysFromNow = new Date(today);
        sevenDaysFromNow.setDate(today.getDate() + 7);

        const generatedNotifications: Notification[] = paymentsWithCustomerNames
            .filter(p => !p.paid)
            .map(p => {
                const dueDate = new Date(p.dueDate);
                const diffTime = dueDate.getTime() - today.getTime();
                const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

                if (diffDays < 0) {
                    return {
                        id: p.id,
                        type: 'overdue',
                        message: `Atrasada há ${Math.abs(diffDays)} dia(s).`,
                        customerName: p.customerName,
                        customerId: p.customerId,
                    } as Notification;
                }

                if (diffDays >= 0 && diffDays <= 7) {
                    let relativeDate = diffDays === 0 ? 'hoje' : diffDays === 1 ? 'amanhã' : `em ${diffDays} dias`;
                    return {
                        id: p.id,
                        type: 'upcoming',
                        message: `Vence ${relativeDate}.`,
                        customerName: p.customerName,
                        customerId: p.customerId,
                    } as Notification;
                }
                return null;
            })
            .filter((n): n is Notification => n !== null)
            .sort((a,b) => {
                const aPayment = payments.find(p => p.id === a.id)!;
                const bPayment = payments.find(p => p.id === b.id)!;
                return new Date(aPayment.dueDate).getTime() - new Date(bPayment.dueDate).getTime();
            });
            
        setNotifications(generatedNotifications);
    }, [paymentsWithCustomerNames]);

  const renderView = () => {
    switch (view) {
      case 'DASHBOARD':
        return <Dashboard 
            payments={paymentsWithCustomerNames} 
            onNavigate={setView}
            onOpenModal={setModal}
            onSelectPayment={handleSelectPayment} 
            customBanner={customBanner}
        />;
      case 'CUSTOMERS':
        return <CustomerList customers={customers} onSelectCustomer={handleSelectCustomer} />;
      case 'CUSTOMER_DETAIL':
        return selectedCustomer && (
          <CustomerDetail
            customer={selectedCustomer}
            payments={paymentsWithCustomerNames}
            sales={sales}
            onBack={() => { setView('CUSTOMERS'); setSelectedCustomerId(null); }}
            onDeleteCustomer={handleRequestDeleteCustomer}
            onAddSale={() => setModal('ADD_SALE')}
            onTogglePayment={handleTogglePayment}
            onSelectPayment={handleSelectPayment}
            onEditCustomer={() => {
                setCustomerToEdit(selectedCustomer);
                setModal('EDIT_CUSTOMER');
            }}
            onGenerateReceipt={(paymentId) => {
                const payment = payments.find(p => p.id === paymentId);
                if (payment) handleGenerateReceipt(payment);
            }}
          />
        );
     case 'CATALOG':
        return <ProductCatalog 
            products={products}
            onAddProduct={() => setModal('ADD_PRODUCT')}
            onEditProduct={(p) => { setProductToEdit(p); setModal('EDIT_PRODUCT'); }}
            onDeleteProduct={(id) => { setProductToDelete(id); setModal('CONFIRM_DELETE_PRODUCT'); }}
            onShareProduct={handleShareProduct}
        />;
    case 'REPORTS':
        return <Reports payments={paymentsWithCustomerNames} sales={salesWithCustomerNames} />;
    case 'AGENDA':
        return <Schedule payments={paymentsWithCustomerNames} onSelectPayment={handleSelectPayment} onTogglePayment={handleTogglePayment} onGenerateReceipt={handleGenerateReceipt} />;
    case 'SETTINGS':
        return (
            <div className="page-container">
                 <h1 className="page-header">Ajustes</h1>
                <Customize theme={theme} onThemeChange={setTheme} onReset={handleResetTheme} customBanner={customBanner} onBannerChange={setCustomBanner} />
                <DatabaseManagement 
                    allData={{customers, products, sales, payments, theme, customBanner}}
                    onLoadData={handleLoadData}
                    onImportData={handleImportData}
                />
            </div>
        )
      default:
        return <Dashboard 
            payments={paymentsWithCustomerNames} 
            onNavigate={setView}
            onOpenModal={setModal}
            onSelectPayment={handleSelectPayment} 
            customBanner={customBanner}
        />;
    }
  };
  
  const renderModal = () => {
    if (!modal) return null;

    let content;
    switch(modal) {
        case 'ADD_CUSTOMER':
            content = <AddCustomerForm onAddCustomer={handleAddCustomer} onClose={() => setModal(null)} />;
            break;
        case 'EDIT_CUSTOMER':
            if (customerToEdit) {
                content = <EditCustomerForm customer={customerToEdit} onEditCustomer={handleEditCustomer} onClose={() => { setModal(null); setCustomerToEdit(null); }} />;
            }
            break;
        case 'ADD_PRODUCT':
             content = <AddProductForm onAddProduct={handleAddProduct} onClose={() => setModal(null)} />;
            break;
        case 'REGISTRATIONS':
            content = <Registrations
                onAddCustomer={() => { setModal('ADD_CUSTOMER'); }}
                onAddProduct={() => { setModal('ADD_PRODUCT'); }}
                onManageProducts={() => { setModal('MANAGE_PRODUCTS'); }}
            />
            break;
        case 'MANAGE_PRODUCTS':
            content = <ProductList 
                products={products} 
                onDelete={(id) => { setProductToDelete(id); setModal('CONFIRM_DELETE_PRODUCT'); }} 
                onEdit={(product) => { setProductToEdit(product); setModal('EDIT_PRODUCT'); }}
            />
            break;
        case 'EDIT_PRODUCT':
            return productToEdit && (
                <Modal onClose={() => { setModal(null); setProductToEdit(null); }}>
                    <AddProductForm
                        product={productToEdit}
                        onAddProduct={(data: Omit<Product, 'id'>) => handleEditProduct({...data, id: productToEdit.id})}
                        onClose={() => { setModal(null); setProductToEdit(null); }}
                    />
                </Modal>
            )
        case 'CONFIRM_DELETE_PRODUCT':
            const productForDeletion = products.find(p => p.id === productToDelete);
            content = productForDeletion && (
                <ConfirmationDialog
                    title="Confirmar Exclusão"
                    message={`Tem certeza que deseja excluir o produto <strong>${productForDeletion.name}</strong>? Ele será mantido no histórico de vendas, mas não poderá ser usado em novas vendas.`}
                    confirmText="Excluir"
                    cancelText="Cancelar"
                    onConfirm={() => handleDeleteProduct(productToDelete!)}
                    onCancel={() => { setModal(null); setProductToDelete(null); }}
                />
            );
            break;
        case 'ADD_SALE':
            if (selectedCustomerId) {
                content = <AddSaleForm customerId={selectedCustomerId} products={products} onAddSale={handleAddSale} onClose={() => setModal(null)} />;
            }
            break;
        case 'EDIT_INSTALLMENTS':
            if (saleData) {
                content = <EditInstallmentsForm saleData={saleData} onSave={handleSaveSaleAndPayments} onClose={() => setModal(null)} />;
            }
            break;
        case 'CONFIRM_PAYMENT':
            if (selectedPayment) {
                 const customer = customers.find(c => c.id === selectedPayment.customerId);
                 content = (
                    <ConfirmationDialog 
                        title="Confirmar Pagamento"
                        message={`Deseja confirmar o recebimento de <strong>${formatCurrency(selectedPayment.amount)}</strong> de <strong>${customer?.name}</strong> referente à parcela ${selectedPayment.installmentNumber}?`}
                        confirmText="Sim, Confirmar"
                        cancelText="Cancelar"
                        onConfirm={handleConfirmPayment}
                        onCancel={() => { setModal(null); setSelectedPayment(null); }}
                    />
                 );
            }
            break;
        case 'EDIT_PAYMENT':
             if (selectedPayment) {
                 const customer = customers.find(c => c.id === selectedPayment.customerId);
                 content = <EditPaymentForm payment={selectedPayment} customerName={customer?.name || ''} onSave={handleSavePaymentEdit} onClose={() => setModal(null)} />;
            }
            break;
        case 'CONFIRM_DELETE_CUSTOMER':
            const customerForDeletion = customers.find(c => c.id === customerToDeleteId);
            content = customerForDeletion && (
                <ConfirmationDialog
                    title="Confirmar Exclusão de Cliente"
                    message={`Tem certeza que deseja excluir <strong>${customerForDeletion.name}</strong>?<br/><br/><strong>Atenção:</strong> Todas as vendas e pagamentos associados a este cliente serão permanentemente removidos. Esta ação não pode ser desfeita.`}
                    confirmText="Sim, Excluir"
                    cancelText="Cancelar"
                    onConfirm={handleConfirmDeleteCustomer}
                    onCancel={() => { setModal(null); setCustomerToDeleteId(null); }}
                />
            );
            break;
        default:
            content = null;
    }

    if (modal === 'MANAGE_PRODUCTS' || modal === 'REGISTRATIONS') {
         return (
             <Modal onClose={() => setModal(null)}>
                 <div style={{background: 'none', padding: 0, boxShadow: 'none'}}>
                    {content}
                    <div className="form-actions">
                        <button className="btn btn-secondary" onClick={() => setModal(null)}>Fechar</button>
                    </div>
                 </div>
            </Modal>
         );
    }
    
    return content ? <Modal onClose={() => setModal(null)}>{content}</Modal> : null;
  }

  const isDetailView = view === 'CUSTOMER_DETAIL';


  return (
    <div className="app-container">
        {!isDetailView && (
            <header>
                <div className="header-profile">
                    <div className="profile-icon">
                        <span className="material-symbols-outlined">person</span>
                    </div>
                    <div className="header-profile-info">
                        <p>Olá, <strong>Vendedor</strong></p>
                    </div>
                </div>
                <div className="header-actions">
                     <NotificationBell
                        notificationCount={notifications.length}
                        onClick={() => setIsNotificationsOpen(p => !p)}
                    />
                    <button className="icon-btn" aria-label="Ajuda">
                        <span className="material-symbols-outlined">help</span>
                    </button>
                </div>
            </header>
        )}
        <main>
            {renderView()}
        </main>
        {!isDetailView && (
            <BottomNav
                currentView={view}
                onNavigate={(newView) => {
                    setView(newView);
                    setSelectedCustomerId(null);
                }}
            />
        )}
        {renderModal()}
        {isNotificationsOpen && (
            <NotificationList
                notifications={notifications}
                onClose={() => setIsNotificationsOpen(false)}
                onNotificationClick={(customerId) => {
                    handleSelectCustomer(customerId);
                    setIsNotificationsOpen(false);
                }}
            />
        )}
    </div>
  );
};

const container = document.getElementById('root');
const root = createRoot(container!);
root.render(<App />);