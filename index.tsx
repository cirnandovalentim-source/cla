import React, { useState, useEffect, useMemo } from 'react';
import { createRoot } from 'react-dom/client';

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

interface Sale {
  id: string;
  customerId: string;
  product: string;
  totalAmount: number;
  installments: number;
  saleDate: string;
}

interface Payment {
  id: string;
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


const generateWhatsAppMessage = (customer: Customer, sale: Sale, payments: Payment[]): string => {
    let message = `Olá ${customer.name.split(' ')[0]},\n\n`;
    message += `Obrigado pela sua compra!\n\n`;
    message += `*Resumo da sua compra:*\n`;
    message += `*- Produto:* ${sale.product}\n`;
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
    <form onSubmit={handleSubmit} className="card">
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
        <button type="submit" className="btn btn-primary">Salvar Cliente</button>
      </div>
    </form>
  );
};

const AddProductForm: React.FC<{ onAddProduct: (product: Omit<Product, 'id'>) => void, onClose: () => void }> = ({ onAddProduct, onClose }) => {
    const [name, setName] = useState('');
    const [price, setPrice] = useState('');
    const [photo, setPhoto] = useState<string | null>(null);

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
        <form onSubmit={handleSubmit} className="card">
            <h2>Novo Produto</h2>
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
                <button type="submit" className="btn btn-primary">Salvar Produto</button>
            </div>
        </form>
    );
};

const AddSaleForm: React.FC<{ customerId: string, products: Product[], onAddSale: (sale: Omit<Sale, 'id'>) => void, onClose: () => void }> = ({ customerId, products, onAddSale, onClose }) => {
    const [productId, setProductId] = useState('');
    const [totalAmount, setTotalAmount] = useState('');
    const [installments, setInstallments] = useState('1');

    useEffect(() => {
        const selectedProduct = products.find(p => p.id === productId);
        if (selectedProduct) {
            setTotalAmount(selectedProduct.price.toString());
        } else {
            setTotalAmount('');
        }
    }, [productId, products]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const amount = parseFloat(totalAmount);
        const numInstallments = parseInt(installments, 10);
        const selectedProduct = products.find(p => p.id === productId);

        if (!selectedProduct || isNaN(amount) || amount <= 0 || isNaN(numInstallments) || numInstallments <= 0) {
            alert('Por favor, insira valores válidos para a venda.');
            return;
        }
        onAddSale({
            customerId,
            product: selectedProduct.name,
            totalAmount: amount,
            installments: numInstallments,
            saleDate: new Date().toISOString(),
        });
    };

    return (
        <form onSubmit={handleSubmit}>
            <h2>Nova Venda</h2>
            <div className="form-group">
                <label htmlFor="product">Produto/Serviço</label>
                <select id="product" value={productId} onChange={(e) => setProductId(e.target.value)} required>
                    <option value="" disabled>Selecione um produto</option>
                    {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
            </div>
            <div className="form-group">
                <label htmlFor="totalAmount">Valor Total (R$)</label>
                <input id="totalAmount" type="number" step="0.01" value={totalAmount} onChange={(e) => setTotalAmount(e.target.value)} required />
            </div>
            <div className="form-group">
                <label htmlFor="installments">Número de Parcelas</label>
                <input id="installments" type="number" min="1" value={installments} onChange={(e) => setInstallments(e.target.value)} required />
            </div>
            <div className="form-actions">
                <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
                <button type="submit" className="btn btn-primary">Gerar Parcelas</button>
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


const Dashboard: React.FC<{payments: Payment[], customers: Customer[], onViewCustomer: (id: string) => void }> = ({ payments, customers, onViewCustomer }) => {
    const today = new Date();
    today.setHours(0,0,0,0);

    const upcomingPayments = payments.filter(p => !p.paid);
    const totalReceivable = upcomingPayments.reduce((sum, p) => sum + p.amount, 0);
    const paymentsToday = upcomingPayments.filter(p => new Date(p.dueDate).setHours(0,0,0,0) === today.getTime());

    const overduePayments = upcomingPayments.filter(p => new Date(p.dueDate) < today)
        .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());

    return (
        <>
            {overduePayments.length > 0 && (
                <div className="card">
                    <h2 className="section-title overdue-title">Pagamentos Atrasados</h2>
                    {overduePayments.map(payment => {
                        const customer = customers.find(c => c.id === payment.customerId);
                        return (
                            <div key={payment.id} className="list-item" onClick={() => customer && onViewCustomer(customer.id)}>
                                <div className="item-info">
                                    <h3>{customer?.name}</h3>
                                    <p>Parcela {payment.installmentNumber} &bull; Vencido em: {formatDate(payment.dueDate)}</p>
                                </div>
                                <div className="item-actions">
                                    <p className="amount amount-overdue">{formatCurrency(payment.amount)}</p>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
            <div className="card dashboard-summary">
                <div className="summary-item">
                    <h2>{formatCurrency(totalReceivable)}</h2>
                    <p>Total a Receber</p>
                </div>
                <div className="summary-item">
                    <h2>{paymentsToday.length}</h2>
                    <p>Recebimentos Hoje</p>
                </div>
            </div>
            <div className="card">
                <h2 className="section-title">Recebimentos de Hoje</h2>
                {paymentsToday.length > 0 ? (
                    paymentsToday.map(payment => {
                        const customer = customers.find(c => c.id === payment.customerId);
                        return (
                            <div key={payment.id} className="list-item" onClick={() => onViewCustomer(customer!.id)}>
                                <div className="item-info">
                                    <h3>{customer?.name}</h3>
                                    <p>Parcela {payment.installmentNumber}</p>
                                </div>
                                <div className="item-actions">
                                    <p className="amount">{formatCurrency(payment.amount)}</p>
                                </div>
                            </div>
                        );
                    })
                ) : (
                    <p className="empty-state">Nenhum recebimento para hoje.</p>
                )}
            </div>
        </>
    );
};

const CustomerList: React.FC<{ customers: Customer[], onSelectCustomer: (id: string) => void }> = ({ customers, onSelectCustomer }) => {
    const [searchTerm, setSearchTerm] = useState('');

    const filteredCustomers = customers.filter(customer =>
        customer.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        customer.address.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="card">
            <h2 className="section-title">Meus Clientes</h2>
            <div className="search-bar-container">
                <input
                    type="text"
                    placeholder="Buscar por nome ou endereço..."
                    className="search-input"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                />
            </div>
            {customers.length > 0 ? (
                filteredCustomers.length > 0 ? (
                    filteredCustomers.map(customer => (
                        <div key={customer.id} className="list-item" onClick={() => onSelectCustomer(customer.id)}>
                            <div className="list-item-avatar">
                                {customer.photo ? (
                                    <img src={customer.photo} alt={customer.name} className="list-item-photo" />
                                ) : (
                                    <div className="list-item-placeholder">
                                        {customer.name.charAt(0)}
                                    </div>
                                )}
                            </div>
                            <div className="item-info">
                                <h3>{customer.name}</h3>
                                <p>{customer.address}</p>
                            </div>
                        </div>
                    ))
                ) : (
                    <div className="empty-state">
                        <p>Nenhum cliente encontrado.</p>
                    </div>
                )
            ) : (
                 <div className="empty-state">
                    <h3>Nenhum cliente cadastrado</h3>
                    <p>Vá para a página de 'Cadastros' para adicionar seu primeiro cliente.</p>
                </div>
            )}
        </div>
    );
};

const ProductList: React.FC<{ products: Product[] }> = ({ products }) => {
    const [searchTerm, setSearchTerm] = useState('');

    const filteredProducts = products.filter(product =>
        product.name.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="card">
            <h2 className="section-title">Meus Produtos</h2>
            <div className="search-bar-container">
                <input
                    type="text"
                    placeholder="Buscar produto..."
                    className="search-input"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                />
            </div>
            {products.length > 0 ? (
                 filteredProducts.length > 0 ? (
                    filteredProducts.map(product => (
                        <div key={product.id} className="list-item" style={{cursor: 'default'}}>
                             <div className="list-item-avatar">
                                {product.photo ? (
                                    <img src={product.photo} alt={product.name} className="list-item-photo product-photo" />
                                ) : (
                                    <div className="list-item-placeholder">
                                        P
                                    </div>
                                )}
                            </div>
                            <div className="item-info">
                                <h3>{product.name}</h3>
                            </div>
                            <div className="item-actions">
                                 <p className="amount">{formatCurrency(product.price)}</p>
                            </div>
                        </div>
                    ))
                 ) : (
                    <div className="empty-state">
                        <p>Nenhum produto encontrado.</p>
                    </div>
                 )
            ) : (
                 <div className="empty-state">
                    <h3>Nenhum produto cadastrado</h3>
                    <p>Vá para a página de 'Cadastros' para adicionar seu primeiro produto.</p>
                </div>
            )}
        </div>
    );
};

const CustomerDetail: React.FC<{ 
    customer: Customer, 
    sales: Sale[], 
    payments: Payment[], 
    onBack: () => void, 
    onAddSaleClick: () => void, 
    onTogglePayment: (id: string) => void,
    isAdmin: boolean,
    onDeleteClick: () => void,
}> = ({ customer, sales, payments, onBack, onAddSaleClick, onTogglePayment, isAdmin, onDeleteClick }) => {
    const customerPayments = payments
        .filter(p => p.customerId === customer.id)
        .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
        
    const customerSales = sales.filter(s => s.customerId === customer.id);
    const totalPurchased = customerSales.reduce((sum, sale) => sum + sale.totalAmount, 0);
    const totalPaid = customerPayments.filter(p => p.paid).reduce((sum, payment) => sum + payment.amount, 0);
    const outstandingBalance = totalPurchased - totalPaid;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return (
        <div className="card">
            <button className="back-button" onClick={onBack}>&larr; Voltar para clientes</button>
            <div className="customer-detail-header">
                <div className="list-item-avatar large">
                    {customer.photo ? (
                        <img src={customer.photo} alt={customer.name} className="list-item-photo" />
                    ) : (
                        <div className="list-item-placeholder">
                            {customer.name.charAt(0)}
                        </div>
                    )}
                </div>
                <div className="customer-detail-info">
                    <h2 className="section-title">{customer.name}</h2>
                    <p>{customer.address}</p>
                    <p>{customer.phone}</p>
                </div>
            </div>
            
            <div className="customer-financial-summary">
                <div className="summary-item">
                    <h3>{formatCurrency(totalPurchased)}</h3>
                    <p>Total Comprado</p>
                </div>
                <div className="summary-item">
                    <h3>{formatCurrency(totalPaid)}</h3>
                    <p>Total Pago</p>
                </div>
                <div className="summary-item">
                    <h3 className={outstandingBalance > 0.01 ? 'balance-positive' : 'balance-zero'}>{formatCurrency(outstandingBalance)}</h3>
                    <p>Saldo Devedor</p>
                </div>
            </div>

            <div className="customer-actions">
                {/* This button is now replaced by the FAB */}
                {/* <button className="btn btn-primary" onClick={onAddSaleClick}>Registrar Nova Venda</button> */}
                {isAdmin && <button className="btn btn-danger" onClick={onDeleteClick}>Excluir Cliente</button>}
            </div>
            
            <h3 className="section-title">Extrato de Pagamentos</h3>
            {customerPayments.length > 0 ? (
                customerPayments.map(payment => {
                    const sale = sales.find(s => s.id === payment.saleId);
                    let statusClass = "status-pending";
                    if (payment.paid) statusClass = "status-paid";
                    else if (new Date(payment.dueDate) < today) statusClass = "status-overdue";

                    return (
                        <div key={payment.id} className="list-item">
                            <div className="item-info">
                                <h3>{sale?.product || 'Venda'}</h3>
                                <p>Parcela {payment.installmentNumber} &bull; Venc: {formatDate(payment.dueDate)}</p>
                            </div>
                            <div className="item-actions" style={{display: 'flex', alignItems: 'center', gap: '1rem'}}>
                                <span className={`status ${statusClass}`}>{payment.paid ? 'Recebido' : (statusClass === 'status-overdue' ? 'Atrasado' : 'Pendente')}</span>
                                <p className="amount">{formatCurrency(payment.amount)}</p>
                                {!payment.paid && <button className="btn btn-success" style={{padding: '0.5rem 1rem'}} onClick={() => onTogglePayment(payment.id)}>Receber</button>}
                            </div>
                        </div>
                    );
                })
            ) : (
                <p className="empty-state">Nenhuma cobrança registrada para este cliente.</p>
            )}
        </div>
    );
};

const Schedule: React.FC<{ payments: Payment[], customers: Customer[], onTogglePayment: (id: string) => void }> = ({ payments, customers, onTogglePayment }) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const upcomingPayments = payments.filter(p => !p.paid);

    const overdue = upcomingPayments.filter(p => new Date(p.dueDate) < today).sort((a,b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
    const todayPayments = upcomingPayments.filter(p => new Date(p.dueDate).setHours(0,0,0,0) === today.getTime());
    const next7days = upcomingPayments.filter(p => {
        const dueDate = new Date(p.dueDate);
        return dueDate > today && dueDate <= new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
    }).sort((a,b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
    
    const renderPayment = (payment: Payment) => {
        const customer = customers.find(c => c.id === payment.customerId);
        let statusClass = "status-pending";
        if (payment.paid) statusClass = "status-paid";
        else if (new Date(payment.dueDate) < today) statusClass = "status-overdue";

        return (
             <div key={payment.id} className="list-item">
                <div className="item-info">
                    <h3>{customer?.name}</h3>
                    <p>Parcela {payment.installmentNumber} &bull; Venc: {formatDate(payment.dueDate)}</p>
                </div>
                <div className="item-actions" style={{display: 'flex', alignItems: 'center', gap: '1rem'}}>
                    <span className={`status ${statusClass}`}>{payment.paid ? 'Recebido' : (statusClass === 'status-overdue' ? 'Atrasado' : 'Pendente')}</span>
                    <p className="amount">{formatCurrency(payment.amount)}</p>
                    {!payment.paid && <button className="btn btn-success" style={{padding: '0.5rem 1rem'}} onClick={() => onTogglePayment(payment.id)}>Receber</button>}
                </div>
            </div>
        )
    }

    return (
        <>
            {overdue.length > 0 && (
                <div className="card">
                    <h2 className="section-title" style={{borderColor: 'var(--danger-color)'}}>Pagamentos Atrasados</h2>
                    {overdue.map(renderPayment)}
                </div>
            )}
            {todayPayments.length > 0 && (
                <div className="card">
                    <h2 className="section-title">Pagamentos de Hoje</h2>
                    {todayPayments.map(renderPayment)}
                </div>
            )}
             {next7days.length > 0 && (
                <div className="card">
                    <h2 className="section-title">Próximos 7 Dias</h2>
                    {next7days.map(renderPayment)}
                </div>
            )}
        </>
    );
};

const Reports: React.FC<{ sales: Sale[], payments: Payment[], customers: Customer[] }> = ({ sales, payments, customers }) => {
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');

    const [reportData, setReportData] = useState<{
        totalSales: number;
        totalReceived: number;
        salesInPeriod: Sale[];
        paymentsInPeriod: Payment[];
    }>({
        totalSales: 0,
        totalReceived: 0,
        salesInPeriod: [],
        paymentsInPeriod: []
    });

    const generateReport = (start: string, end: string) => {
        const startDateObj = new Date(start + 'T00:00:00');
        const endDateObj = new Date(end + 'T23:59:59');

        const filteredSales = sales.filter(s => {
            const saleDate = new Date(s.saleDate);
            return saleDate >= startDateObj && saleDate <= endDateObj;
        });

        const filteredPayments = payments.filter(p => {
            if (!p.paid || !p.paymentDate) return false;
            const paymentDate = new Date(p.paymentDate);
            return paymentDate >= startDateObj && paymentDate <= endDateObj;
        });

        const totalSales = filteredSales.reduce((sum, s) => sum + s.totalAmount, 0);
        const totalReceived = filteredPayments.reduce((sum, p) => sum + p.amount, 0);

        setReportData({
            totalSales,
            totalReceived,
            salesInPeriod: filteredSales.sort((a, b) => new Date(b.saleDate).getTime() - new Date(a.saleDate).getTime()),
            paymentsInPeriod: filteredPayments.sort((a, b) => new Date(b.paymentDate!).getTime() - new Date(a.paymentDate!).getTime())
        });
    };
    
    useEffect(() => {
        const today = new Date();
        const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
        const lastDayOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);

        const start = toInputDate(firstDayOfMonth.toISOString());
        const end = toInputDate(lastDayOfMonth.toISOString());
        
        setStartDate(start);
        setEndDate(end);
        generateReport(start, end);
    }, [sales, payments]);

    const handleApplyFilters = () => {
        if (!startDate || !endDate) {
            alert("Por favor, selecione as datas de início e fim.");
            return;
        }
        if (new Date(startDate) > new Date(endDate)) {
            alert("A data de início não pode ser posterior à data de fim.");
            return;
        }
        generateReport(startDate, endDate);
    };

    return (
        <div className="card">
            <h2 className="section-title">Relatórios</h2>
            
            <div className="report-filters">
                <div className="form-group">
                    <label htmlFor="startDate">Data Início</label>
                    <input type="date" id="startDate" value={startDate} onChange={e => setStartDate(e.target.value)} />
                </div>
                <div className="form-group">
                    <label htmlFor="endDate">Data Fim</label>
                    <input type="date" id="endDate" value={endDate} onChange={e => setEndDate(e.target.value)} />
                </div>
                <button className="btn btn-primary" onClick={handleApplyFilters}>Filtrar</button>
            </div>
            
            <div className="dashboard-summary report-summary">
                 <div className="summary-item">
                    <h2>{formatCurrency(reportData.totalSales)}</h2>
                    <p>Total de Vendas</p>
                </div>
                <div className="summary-item">
                    <h2>{formatCurrency(reportData.totalReceived)}</h2>
                    <p>Total Recebido</p>
                </div>
            </div>

            <div className="report-section">
                <h3 className="section-title report-section-title">Vendas no Período</h3>
                <div className="report-results">
                    {reportData.salesInPeriod.length > 0 ? (
                        reportData.salesInPeriod.map(sale => {
                            const customer = customers.find(c => c.id === sale.customerId);
                            return (
                                <div key={sale.id} className="list-item">
                                   <div className="item-info">
                                        <h3>{customer?.name || 'Cliente não encontrado'}</h3>
                                        <p>{sale.product} &bull; {formatDate(sale.saleDate)}</p>
                                    </div>
                                    <div className="item-actions">
                                        <p className="amount">{formatCurrency(sale.totalAmount)}</p>
                                    </div>
                                </div>
                            )
                        })
                    ) : <p className="empty-state">Nenhuma venda encontrada no período.</p>}
                </div>
            </div>

            <div className="report-section">
                <h3 className="section-title report-section-title">Recebimentos no Período</h3>
                 <div className="report-results">
                    {reportData.paymentsInPeriod.length > 0 ? (
                        reportData.paymentsInPeriod.map(payment => {
                            const customer = customers.find(c => c.id === payment.customerId);
                            return (
                                <div key={payment.id} className="list-item">
                                   <div className="item-info">
                                        <h3>{customer?.name || 'Cliente não encontrado'}</h3>
                                        <p>Parcela {payment.installmentNumber} &bull; Recebido em: {formatDate(payment.paymentDate!)}</p>
                                    </div>
                                    <div className="item-actions">
                                        <p className="amount">{formatCurrency(payment.amount)}</p>
                                    </div>
                                </div>
                            )
                        })
                    ) : <p className="empty-state">Nenhum recebimento encontrado no período.</p>}
                </div>
            </div>
        </div>
    );
};

const Customize: React.FC<{ theme: Theme, onSave: (newTheme: Theme) => void, onReset: () => void }> = ({ theme, onSave, onReset }) => {
    const [primaryColor, setPrimaryColor] = useState(theme.primaryColor);
    const [secondaryColor, setSecondaryColor] = useState(theme.secondaryColor);
    const [backgroundColor, setBackgroundColor] = useState(theme.backgroundColor);

    const handleSave = () => {
        onSave({ primaryColor, secondaryColor, backgroundColor });
        alert("Tema salvo com sucesso!");
    };

    return (
        <div className="card">
            <h2 className="section-title">Personalizar Aparência</h2>
            
            <div className="customize-section">
                <h3>Cores do Tema</h3>
                <div className="color-picker-group">
                    <label htmlFor="primaryColor">Cor Primária</label>
                    <div className="color-input-wrapper">
                        <input type="color" id="primaryColor" value={primaryColor} onChange={e => setPrimaryColor(e.target.value)} />
                        <span>{primaryColor}</span>
                    </div>
                </div>
                 <div className="color-picker-group">
                    <label htmlFor="secondaryColor">Cor Secundária</label>
                    <div className="color-input-wrapper">
                        <input type="color" id="secondaryColor" value={secondaryColor} onChange={e => setSecondaryColor(e.target.value)} />
                        <span>{secondaryColor}</span>
                    </div>
                </div>
                 <div className="color-picker-group">
                    <label htmlFor="backgroundColor">Cor de Fundo</label>
                    <div className="color-input-wrapper">
                        <input type="color" id="backgroundColor" value={backgroundColor} onChange={e => setBackgroundColor(e.target.value)} />
                        <span>{backgroundColor}</span>
                    </div>
                </div>
            </div>

            <div className="customize-section">
                <h3>Pré-visualização</h3>
                <div className="theme-preview" style={{ backgroundColor: backgroundColor }}>
                    <div className="preview-item">
                        <button className="btn" style={{ backgroundColor: primaryColor, color: 'white' }}>Botão Primário</button>
                    </div>
                    <div className="preview-item">
                         <button className="btn" style={{ backgroundColor: secondaryColor, color: 'white' }}>Botão Secundário</button>
                    </div>
                     <div className="preview-item">
                        <h4 style={{ borderBottom: `2px solid ${primaryColor}`, color: '#343a40' }}>Título de Seção</h4>
                    </div>
                    <div className="preview-item">
                        <p>Um texto de exemplo usando a <span style={{ color: secondaryColor, fontWeight: 500 }}>cor secundária</span> para destaque.</p>
                    </div>
                </div>
            </div>
            
            <div className="form-actions">
                <button type="button" className="btn btn-secondary" onClick={onReset}>Restaurar Padrões</button>
                <button type="button" className="btn btn-primary" onClick={handleSave}>Salvar Alterações</button>
            </div>
        </div>
    );
};

const ImportData: React.FC<{
    onImportCustomers: (customers: Omit<Customer, 'id' | 'photo'>[]) => void;
    onImportProducts: (products: Omit<Product, 'id' | 'photo'>[]) => void;
    onClose: () => void;
}> = ({ onImportCustomers, onImportProducts, onClose }) => {
    const [importType, setImportType] = useState<'customers' | 'products'>('customers');
    const [parsedData, setParsedData] = useState<any[]>([]);
    const [errors, setErrors] = useState<string[]>([]);
    const [fileName, setFileName] = useState('');

    const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        setFileName(file.name);
        const reader = new FileReader();
        reader.onload = (e) => {
            const text = e.target?.result as string;
            parseCSV(text);
        };
        reader.readAsText(file);
    };

    const parseCSV = (text: string) => {
        const rows: string[][] = [];
        let currentRow: string[] = [];
        let currentField = '';
        let inQuotes = false;
    
        // Normalize line endings and add a final newline to simplify parsing loop
        const cleanText = text.trim().replace(/\r\n/g, '\n').replace(/\r/g, '\n') + '\n';
    
        for (let i = 0; i < cleanText.length; i++) {
            const char = cleanText[i];
    
            if (inQuotes) {
                if (char === '"') {
                    // Check for escaped quote ("")
                    if (i + 1 < cleanText.length && cleanText[i + 1] === '"') {
                        currentField += '"';
                        i++; // Skip the next quote
                    } else {
                        inQuotes = false;
                    }
                } else {
                    currentField += char;
                }
            } else {
                if (char === '"') {
                    inQuotes = true;
                } else if (char === ',') {
                    currentRow.push(currentField);
                    currentField = '';
                } else if (char === '\n') {
                    currentRow.push(currentField);
                    // Avoid adding empty rows from multiple newlines
                    if (currentRow.length > 1 || (currentRow.length === 1 && currentRow[0].trim() !== '')) {
                         rows.push(currentRow);
                    }
                    currentRow = [];
                    currentField = '';
                } else {
                    currentField += char;
                }
            }
        }
    
        if (rows.length < 2) {
            setErrors(["Arquivo CSV vazio ou contém apenas o cabeçalho."]);
            setParsedData([]);
            return;
        }
    
        const headerRow = rows[0];
        const header = headerRow.map(h => h.trim().toLowerCase());
        const dataRows = rows.slice(1);
        const data = [];
        const newErrors: string[] = [];
    
        const expectedHeaders = importType === 'customers' ? ['name', 'address', 'phone'] : ['name', 'price'];
        if (expectedHeaders.some(h => !header.includes(h))) {
             newErrors.push(`Cabeçalho inválido. Esperado: "${expectedHeaders.join(',')}"`);
             setErrors(newErrors);
             setParsedData([]);
             return;
        }
    
        for (let i = 0; i < dataRows.length; i++) {
            const values = dataRows[i];
            if (values.length !== header.length) {
                newErrors.push(`Linha ${i + 2}: Número incorreto de colunas. Esperado ${header.length}, encontrado ${values.length}.`);
                continue;
            }
            const row: any = {};
            header.forEach((h, index) => {
                row[h] = values[index]?.trim() || '';
            });
            data.push(row);
        }
    
        setParsedData(data);
        setErrors(newErrors);
    };

    const handleImport = () => {
        if (errors.length > 0) {
            alert('Corrija os erros na planilha antes de importar.');
            return;
        }

        if (importType === 'customers') {
            const customersToImport = parsedData.map(row => ({
                name: row.name || '',
                address: row.address || '',
                phone: row.phone || '',
            })).filter(c => c.name);
            onImportCustomers(customersToImport);
        } else {
            const productsToImport = parsedData.map(row => ({
                name: row.name || '',
                price: parseFloat(row.price) || 0,
            })).filter(p => p.name && p.price > 0);
            onImportProducts(productsToImport);
        }
         alert(`${parsedData.length} itens importados com sucesso!`);
         onClose();
    };

    const instructions = importType === 'customers'
        ? 'A planilha deve conter as colunas: name,address,phone'
        : 'A planilha deve conter as colunas: name,price';

    return (
        <div className="card">
            <button className="back-button" onClick={onClose}>&larr; Voltar para Cadastros</button>
            <h2>Importar Dados de Planilha (CSV)</h2>
            
            <div className="form-group">
                <label>Tipo de Importação</label>
                <select value={importType} onChange={e => {
                    setImportType(e.target.value as any);
                    setParsedData([]);
                    setErrors([]);
                    setFileName('');
                }}>
                    <option value="customers">Clientes</option>
                    <option value="products">Produtos</option>
                </select>
            </div>
            
            <div className="import-instructions">
                <p><strong>Formato esperado:</strong></p>
                <p>Salve sua planilha (Excel, Google Sheets) como um arquivo CSV (valores separados por vírgula).</p>
                <p>A primeira linha deve ser o cabeçalho: <code>{instructions.split(': ')[1]}</code></p>
            </div>
            
            <div className="form-group">
                <label htmlFor="csv-upload" className="file-upload-label btn">
                    {fileName || 'Escolher arquivo CSV'}
                </label>
                <input id="csv-upload" type="file" accept=".csv" onChange={handleFileChange} style={{ display: 'none' }} />
            </div>

            {errors.length > 0 && (
                <div className="import-errors">
                    <h4>Erros Encontrados:</h4>
                    {errors.map((err, i) => <p key={i}>- {err}</p>)}
                </div>
            )}

            {parsedData.length > 0 && (
                <div className="import-preview">
                    <h4>Pré-visualização dos Dados ({parsedData.length} linhas)</h4>
                    <div className="table-container">
                        <table>
                            <thead>
                                <tr>
                                    {Object.keys(parsedData[0]).map(key => <th key={key}>{key}</th>)}
                                </tr>
                            </thead>
                            <tbody>
                                {parsedData.slice(0, 10).map((row, i) => ( // show first 10
                                    <tr key={i}>
                                        {Object.values(row).map((val: any, j) => <td key={j}>{val}</td>)}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                         {parsedData.length > 10 && <p style={{textAlign: 'center', padding: '0.5rem'}}>... e mais {parsedData.length - 10} linha(s).</p>}
                    </div>
                </div>
            )}
            
            <div className="form-actions">
                <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
                <button type="button" className="btn btn-primary" onClick={handleImport} disabled={parsedData.length === 0 || errors.length > 0}>
                    Confirmar Importação
                </button>
            </div>
        </div>
    );
};

const Registrations: React.FC<{
    onAddCustomer: (customerData: Omit<Customer, 'id'>) => void;
    onAddProduct: (productData: Omit<Product, 'id'>) => void;
    onImportCustomers: (customers: Omit<Customer, 'id' | 'photo'>[]) => void;
    onImportProducts: (products: Omit<Product, 'id' | 'photo'>[]) => void;
}> = ({ onAddCustomer, onAddProduct, onImportCustomers, onImportProducts }) => {
    const [view, setView] = useState<'menu' | 'addCustomer' | 'addProduct' | 'importData'>('menu');

    const renderContent = () => {
        switch (view) {
            case 'addCustomer':
                return <AddCustomerForm onAddCustomer={onAddCustomer} onClose={() => setView('menu')} />;
            case 'addProduct':
                return <AddProductForm onAddProduct={onAddProduct} onClose={() => setView('menu')} />;
            case 'importData':
                return <ImportData onImportCustomers={onImportCustomers} onImportProducts={onImportProducts} onClose={() => setView('menu')} />;
            case 'menu':
            default:
                return (
                    <div className="card">
                         <h2 className="section-title">Central de Cadastros</h2>
                         <div className="registration-menu">
                            <div className="menu-card" onClick={() => setView('addCustomer')}>
                                <h3>Novo Cliente</h3>
                                <p>Adicione um novo cliente ao seu catálogo.</p>
                            </div>
                            <div className="menu-card" onClick={() => setView('addProduct')}>
                                <h3>Novo Produto</h3>
                                <p>Adicione um novo produto ou serviço.</p>
                            </div>
                            <div className="menu-card full-width" onClick={() => setView('importData')}>
                                <h3>Importar de Planilha</h3>
                                <p>Adicione múltiplos clientes ou produtos de um arquivo CSV.</p>
                            </div>
                         </div>
                    </div>
                );
        }
    };
    
    return <>{renderContent()}</>;
};

// --- Main App Component ---
const App: React.FC = () => {
    const DEFAULT_THEME: Theme = {
        primaryColor: '#007bff',
        secondaryColor: '#6c757d',
        backgroundColor: '#f4f7f6',
    };

    // --- State Management ---
    const [customers, setCustomers] = useLocalStorage<Customer[]>('customers', []);
    const [products, setProducts] = useLocalStorage<Product[]>('products', []);
    const [sales, setSales] = useLocalStorage<Sale[]>('sales', []);
    const [payments, setPayments] = useLocalStorage<Payment[]>('payments', []);
    const [isAdmin, setIsAdmin] = useLocalStorage<boolean>('isAdmin', false);
    const [theme, setTheme] = useLocalStorage<Theme>('appTheme', DEFAULT_THEME);

    const [activeView, setActiveView] = useState('dashboard');
    const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
    const [modal, setModal] = useState<string | null>(null);
    const [pendingSaleData, setPendingSaleData] = useState<Omit<Sale, 'id'> | null>(null);
    const [customerToDelete, setCustomerToDelete] = useState<Customer | null>(null);
    
    // --- Theme Application Effect ---
    useEffect(() => {
        const root = document.documentElement;
        root.style.setProperty('--primary-color', theme.primaryColor);
        root.style.setProperty('--primary-dark', darkenColor(theme.primaryColor, 15));
        root.style.setProperty('--secondary-color', theme.secondaryColor);
        root.style.setProperty('--background-color', theme.backgroundColor);
    }, [theme]);

    // --- Data Handlers ---
    const handleAddCustomer = (customerData: Omit<Customer, 'id'>) => {
        const newCustomer = { ...customerData, id: generateId() };
        setCustomers(prev => [...prev, newCustomer]);
        alert(`Cliente "${newCustomer.name}" cadastrado com sucesso!`);
    };

    const handleAddProduct = (productData: Omit<Product, 'id'>) => {
        const newProduct = { ...productData, id: generateId() };
        setProducts(prev => [...prev, newProduct]);
        alert(`Produto "${newProduct.name}" cadastrado com sucesso!`);
    };

    const handleAddSale = (saleData: Omit<Sale, 'id'>) => {
        setPendingSaleData(saleData);
        setModal('editInstallments');
    };
    
    const handleImportCustomers = (customersToImport: Omit<Customer, 'id' | 'photo'>[]) => {
        const newCustomers = customersToImport.map(c => ({
            ...c,
            id: generateId(),
            photo: undefined
        }));
        setCustomers(prev => [...prev, ...newCustomers]);
    };

    const handleImportProducts = (productsToImport: Omit<Product, 'id' | 'photo'>[]) => {
        const newProducts = productsToImport.map(p => ({
            ...p,
            id: generateId(),
            photo: undefined
        }));
        setProducts(prev => [...prev, ...newProducts]);
    };

    const handleSaveSaleAndPayments = (paymentsData: Omit<Payment, 'id' | 'saleId'>[]) => {
        if (!pendingSaleData) return;
        const newSale = { ...pendingSaleData, id: generateId() };
        const newPayments = paymentsData.map(p => ({
            ...p,
            id: generateId(),
            saleId: newSale.id
        }));
        setSales(prev => [...prev, newSale]);
        setPayments(prev => [...prev, ...newPayments]);
        setModal(null);
        setPendingSaleData(null);
        
        const customer = customers.find(c => c.id === newSale.customerId);
        if (customer && customer.phone) {
             const message = generateWhatsAppMessage(customer, newSale, newPayments);
             const whatsappUrl = `https://wa.me/${formatPhoneNumberForWhatsApp(customer.phone)}?text=${encodeURIComponent(message)}`;
             window.open(whatsappUrl, '_blank');
        }
    };
    
    const handleTogglePayment = (paymentId: string) => {
        let customer: Customer | undefined;
        let paymentToUpdate: Payment | undefined;
        let outstandingBalance = 0;

        setPayments(prevPayments => {
            const updatedPayments = prevPayments.map(p => {
                if (p.id === paymentId) {
                    paymentToUpdate = { ...p, paid: !p.paid, paymentDate: new Date().toISOString() };
                    return paymentToUpdate;
                }
                return p;
            });
            
             if (paymentToUpdate) {
                customer = customers.find(c => c.id === paymentToUpdate!.customerId);
                const customerSales = sales.filter(s => s.customerId === customer?.id);
                const totalPurchased = customerSales.reduce((sum, sale) => sum + sale.totalAmount, 0);
                const totalPaid = updatedPayments.filter(p => p.customerId === customer?.id && p.paid).reduce((sum, p) => sum + p.amount, 0);
                outstandingBalance = totalPurchased - totalPaid;
            }

            return updatedPayments;
        });
        
        if (customer && paymentToUpdate && customer.phone) {
            const message = generatePaymentReceiptMessage(customer, paymentToUpdate, outstandingBalance);
            const whatsappUrl = `https://wa.me/${formatPhoneNumberForWhatsApp(customer.phone)}?text=${encodeURIComponent(message)}`;
            window.open(whatsappUrl, '_blank');
        }
    };

    const handleDeleteCustomer = () => {
        if (!customerToDelete) return;
        const customerId = customerToDelete.id;
        setCustomers(prev => prev.filter(c => c.id !== customerId));
        setSales(prev => prev.filter(s => s.customerId !== customerId));
        setPayments(prev => prev.filter(p => p.customerId !== customerId));
        setSelectedCustomerId(null);
        setCustomerToDelete(null);
        setModal(null);
    };

    const handleSaveTheme = (newTheme: Theme) => {
        setTheme(newTheme);
    };

    const handleResetTheme = () => {
        setTheme(DEFAULT_THEME);
    };

    // --- UI Navigation ---
    const handleSelectCustomer = (id: string) => {
        setSelectedCustomerId(id);
        setActiveView('customers');
    };

    const handleBackToCustomerList = () => {
        setSelectedCustomerId(null);
    };
    
    const openAddSaleModal = () => {
        if (selectedCustomerId) {
            setModal('addSale');
        }
    };

    const renderView = () => {
        if (activeView === 'customers' && selectedCustomerId) {
            const customer = customers.find(c => c.id === selectedCustomerId);
            if (customer) {
                return <CustomerDetail 
                            customer={customer}
                            sales={sales}
                            payments={payments}
                            onBack={handleBackToCustomerList}
                            onAddSaleClick={openAddSaleModal}
                            onTogglePayment={handleTogglePayment}
                            isAdmin={isAdmin}
                            onDeleteClick={() => {
                                setCustomerToDelete(customer);
                                setModal('confirmDelete');
                            }}
                        />;
            }
        }
        
        switch (activeView) {
            case 'dashboard':
                return <Dashboard payments={payments} customers={customers} onViewCustomer={handleSelectCustomer} />;
            case 'customers':
                return <CustomerList customers={customers} onSelectCustomer={handleSelectCustomer} />;
            case 'products':
                return <ProductList products={products} />;
            case 'schedule':
                return <Schedule payments={payments} customers={customers} onTogglePayment={handleTogglePayment} />;
            case 'reports':
                return <Reports sales={sales} payments={payments} customers={customers} />;
            case 'customize':
                return <Customize theme={theme} onSave={handleSaveTheme} onReset={handleResetTheme} />;
            case 'registrations':
                return <Registrations 
                            onAddCustomer={handleAddCustomer} 
                            onAddProduct={handleAddProduct}
                            onImportCustomers={handleImportCustomers}
                            onImportProducts={handleImportProducts}
                        />;
            default:
                return <Dashboard payments={payments} customers={customers} onViewCustomer={handleSelectCustomer} />;
        }
    };
    
    const renderModal = () => {
        if (!modal) return null;

        switch (modal) {
            case 'addSale':
                 if (selectedCustomerId) {
                    return (
                        <Modal onClose={() => setModal(null)}>
                            <AddSaleForm 
                                customerId={selectedCustomerId}
                                products={products}
                                onAddSale={handleAddSale} 
                                onClose={() => setModal(null)} 
                            />
                        </Modal>
                    );
                }
                return null;
            case 'editInstallments':
                if (pendingSaleData) {
                    return (
                        <Modal onClose={() => setModal(null)}>
                            <EditInstallmentsForm
                                saleData={pendingSaleData}
                                onSave={handleSaveSaleAndPayments}
                                onClose={() => { setModal(null); setPendingSaleData(null); }}
                            />
                        </Modal>
                    );
                }
                return null;
            case 'confirmDelete':
                 if (customerToDelete) {
                     return (
                         <Modal onClose={() => setModal(null)}>
                             <div className="confirmation-dialog">
                                 <h2>Confirmar Exclusão</h2>
                                 <p>Você está prestes a excluir o cliente <strong>{customerToDelete.name}</strong> e todos os seus dados de vendas e pagamentos associados.</p>
                                 <p><strong>Esta ação é irreversível.</strong></p>
                                 <div className="form-actions">
                                     <button type="button" className="btn btn-secondary" onClick={() => setModal(null)}>Cancelar</button>
                                     <button type="button" className="btn btn-danger" onClick={handleDeleteCustomer}>Excluir Definitivamente</button>
                                 </div>
                             </div>
                         </Modal>
                     );
                 }
                return null;

            default:
                return null;
        }
    };
    
    const Fab: React.FC<{ onClick: () => void }> = ({ onClick }) => (
        <button className="fab" onClick={onClick} aria-label="Adicionar nova venda">+</button>
    );

    // The FAB is now only for adding a sale to a selected customer
    const showFab = activeView === 'customers' && !!selectedCustomerId;

    return (
        <div className="app-container">
            <header>
                <h1>Vendas Porta a Porta</h1>
            </header>
            <nav>
                <button className={activeView === 'dashboard' ? 'active' : ''} onClick={() => { setActiveView('dashboard'); setSelectedCustomerId(null); }}>Início</button>
                <button className={activeView === 'customers' ? 'active' : ''} onClick={() => setActiveView('customers')}>Clientes</button>
                <button className={activeView === 'products' ? 'active' : ''} onClick={() => setActiveView('products')}>Produtos</button>
                <button className={activeView === 'registrations' ? 'active' : ''} onClick={() => setActiveView('registrations')}>Cadastros</button>
                <button className={activeView === 'schedule' ? 'active' : ''} onClick={() => setActiveView('schedule')}>Agenda</button>
                <button className={activeView === 'reports' ? 'active' : ''} onClick={() => setActiveView('reports')}>Relatórios</button>
                <button className={activeView === 'customize' ? 'active' : ''} onClick={() => setActiveView('customize')}>Personalizar</button>
            </nav>
            <main>
                {renderView()}
            </main>
            {showFab && <Fab onClick={openAddSaleModal} />}
            {renderModal()}
        </div>
    );
};

const container = document.getElementById('root');
const root = createRoot(container!);
root.render(<App />);