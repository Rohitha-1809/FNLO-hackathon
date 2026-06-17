import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { 
  FileText, 
  Upload, 
  Table, 
  Moon, 
  Sun, 
  CheckCircle2, 
  AlertTriangle, 
  Clock, 
  Eye, 
  Plus, 
  Search, 
  X, 
  FileUp, 
  ChevronRight,
  Info
} from 'lucide-react';

// Interfaces mapping the backend DTOs/Entities
interface FnolDto {
  policyNumber: string | null;
  incidentDate: string | null; // YYYY-MM-DD
  claimType: string | null;
  description: string;
  location: string | null;
  status?: string;
}

interface ClaimRecord extends FnolDto {
  id: number;
  status: string;
  createdAt: string;
}

interface Toast {
  id: string;
  message: string;
  type: 'success' | 'error';
}

export default function App() {
  // Navigation & UI States
  const [currentView, setCurrentView] = useState<'intake' | 'dashboard'>('intake');
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');
  
  // Data States
  const [claims, setClaims] = useState<ClaimRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'NEW' | 'REVIEWED'>('ALL');
  
  // File / Text Input States
  const [manualText, setManualText] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragActive, setIsDragActive] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  
  // Review Form States
  const [extractedForm, setExtractedForm] = useState<FnolDto | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [extractionTracker, setExtractionTracker] = useState<Record<string, 'extracted' | 'missing'>>({});
  
  // Modal State
  const [activeClaim, setActiveClaim] = useState<ClaimRecord | null>(null);
  
  // Toast State
  const [toasts, setToasts] = useState<Toast[]>([]);
  
  // Refs
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Initialize Theme and load Claims List
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    fetchClaims();
  }, []);

  const fetchClaims = async () => {
    try {
      const response = await axios.get('/api/fnol/list');
      setClaims(response.data);
    } catch (error) {
      showToast("Failed to fetch claims list.", "error");
    }
  };

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  };

  // Drag and drop handlers
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setIsDragActive(true);
    } else if (e.type === "dragleave") {
      setIsDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      validateAndSetFile(file);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      validateAndSetFile(e.target.files[0]);
    }
  };

  const validateAndSetFile = (file: File) => {
    const validTypes = ['text/plain', 'application/pdf'];
    if (validTypes.includes(file.type) || file.name.endsWith('.pdf') || file.name.endsWith('.txt')) {
      setSelectedFile(file);
      showToast(`Selected file: ${file.name}`);
    } else {
      showToast("Only PDF and TXT files are supported.", "error");
    }
  };

  // Trigger Backend Extraction
  const handleExtract = async () => {
    if (!selectedFile && !manualText.trim()) {
      showToast("Please upload a file or write a description first.", "error");
      return;
    }

    setIsExtracting(true);
    setExtractedForm(null);
    setFormErrors({});

    const formData = new FormData();
    if (selectedFile) {
      formData.append('file', selectedFile);
    }
    if (manualText) {
      formData.append('text', manualText);
    }

    try {
      const response = await axios.post('/api/fnol/extract', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });

      const data: FnolDto = response.data;
      
      // Determine which fields were extracted successfully and which are missing
      const tracker: Record<string, 'extracted' | 'missing'> = {};
      tracker.policyNumber = data.policyNumber ? 'extracted' : 'missing';
      tracker.incidentDate = data.incidentDate ? 'extracted' : 'missing';
      tracker.claimType = data.claimType ? 'extracted' : 'missing';
      tracker.location = data.location ? 'extracted' : 'missing';
      tracker.description = data.description ? 'extracted' : 'missing';

      // Always supply a default description if backend returns empty
      if (!data.description) {
        data.description = manualText || "New claim record";
      }

      setExtractionTracker(tracker);
      setExtractedForm(data);
      showToast("Data extracted successfully by AI. Please review the details.");
    } catch (error: any) {
      showToast(error.response?.data?.error || "AI extraction failed.", "error");
    } finally {
      setIsExtracting(false);
    }
  };

  // Review Form Edit Handlers
  const handleFormChange = (field: keyof FnolDto, value: string) => {
    if (!extractedForm) return;
    setExtractedForm(prev => {
      if (!prev) return null;
      return {
        ...prev,
        [field]: value === '' ? null : value
      };
    });

    // Clear validation error when typing
    if (formErrors[field]) {
      setFormErrors(prev => {
        const copy = { ...prev };
        delete copy[field];
        return copy;
      });
    }
  };

  // Submit Reviewed Claim to DB
  const handleSaveClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extractedForm) return;

    // Validate client-side
    const errors: Record<string, string> = {};
    if (!extractedForm.description || !extractedForm.description.trim()) {
      errors.description = "Claim description is required.";
    }
    
    // Validate date format is correct if entered
    if (extractedForm.incidentDate) {
      const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
      if (!dateRegex.test(extractedForm.incidentDate)) {
        errors.incidentDate = "Date must be in YYYY-MM-DD format.";
      }
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      showToast("Please correct the validation errors.", "error");
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        ...extractedForm,
        status: 'REVIEWED' // Mark as reviewed upon submission
      };

      const response = await axios.post('/api/fnol/save', payload);
      showToast(`Claim persisted successfully! ID: ${response.data.id}`);
      
      // Reset intake screen states
      setExtractedForm(null);
      setSelectedFile(null);
      setManualText('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      
      // Refresh claims list & navigate to list dashboard
      await fetchClaims();
      setCurrentView('dashboard');
    } catch (error: any) {
      showToast(error.response?.data?.error || "Failed to persist claim in database.", "error");
    } finally {
      setIsSaving(false);
    }
  };

  // Filter and search logic for the table list
  const filteredClaims = claims.filter(c => {
    const matchesSearch = 
      (c.policyNumber && c.policyNumber.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (c.description && c.description.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (c.claimType && c.claimType.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (c.location && c.location.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesStatus = 
      statusFilter === 'ALL' || 
      c.status.toUpperCase() === statusFilter;

    return matchesSearch && matchesStatus;
  });

  return (
    <div className="app-container">
      {/* Sidebar navigation */}
      <aside className="sidebar">
        <div className="logo-section">
          <div className="logo-icon">
            <FileText size={20} />
          </div>
          <span className="logo-text">IntelliFNOL</span>
        </div>

        <nav className="nav-links">
          <div 
            className={`nav-item ${currentView === 'intake' ? 'active' : ''}`}
            onClick={() => setCurrentView('intake')}
          >
            <Plus size={18} />
            <span>New Claim Intake</span>
          </div>
          <div 
            className={`nav-item ${currentView === 'dashboard' ? 'active' : ''}`}
            onClick={() => setCurrentView('dashboard')}
          >
            <Table size={18} />
            <span>Claims Dashboard</span>
          </div>
        </nav>

        <div className="sidebar-footer">
          <button 
            className="theme-toggle" 
            onClick={() => setTheme(prev => prev === 'light' ? 'dark' : 'light')}
            title="Toggle theme"
          >
            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          </button>
          <div style={{ fontSize: '0.75rem', color: '#64748b', textAlign: 'center' }}>
            H2 Database Enabled
          </div>
        </div>
      </aside>

      {/* Main Content Pane */}
      <main className="content-wrapper">
        <header className="top-bar">
          <h1 className="top-bar-title">
            {currentView === 'intake' ? 'First Notice of Loss Intake' : 'Active Claims Registry'}
          </h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span className="badge badge-primary">{claims.length} Claims Total</span>
          </div>
        </header>

        <div className="view-container">
          
          {/* VIEW 1: INTAKE & EXTRACT & REVIEW */}
          {currentView === 'intake' && (
            <div className="grid-2col">
              
              {/* Left Column: Input Panel */}
              <div className="card-panel" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <h3 style={{ marginBottom: '8px' }}>1. Unstructured Claim Intake</h3>
                
                {/* File Dropzone */}
                <div 
                  className={`dropzone ${isDragActive ? 'active' : ''}`}
                  onDragEnter={handleDrag}
                  onDragOver={handleDrag}
                  onDragLeave={handleDrag}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    onChange={handleFileChange} 
                    style={{ display: 'none' }}
                    accept=".pdf,.txt" 
                  />
                  <div className="dropzone-icon">
                    <Upload size={24} />
                  </div>
                  <div>
                    <p style={{ fontWeight: 600, fontSize: '0.95rem', marginBottom: '4px' }}>
                      Drag and drop your claim PDF or TXT file here
                    </p>
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      or click to browse from files
                    </p>
                  </div>
                  {selectedFile && (
                    <div className="badge badge-success" style={{ textTransform: 'none', wordBreak: 'break-all' }}>
                      <FileUp size={12} style={{ marginRight: '4px' }} />
                      {selectedFile.name}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px' }}>
                  <div style={{ height: '1px', flex: 1, backgroundColor: 'var(--border-color)' }}></div>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-light)' }}>OR MANUAL DESCRIPTION</span>
                  <div style={{ height: '1px', flex: 1, backgroundColor: 'var(--border-color)' }}></div>
                </div>

                {/* Text Area Manual Input */}
                <div className="form-group">
                  <label className="form-label">Type claim description details</label>
                  <textarea 
                    className="form-input" 
                    rows={8}
                    placeholder="Provide details about the incident, location, date, policy number, and damage type..."
                    value={manualText}
                    onChange={(e) => setManualText(e.target.value)}
                    style={{ resize: 'vertical' }}
                  />
                </div>

                <button 
                  className="btn btn-primary" 
                  onClick={handleExtract}
                  disabled={isExtracting || (!selectedFile && !manualText.trim())}
                  style={{ width: '100%' }}
                >
                  {isExtracting ? (
                    <>
                      <div className="spinner" />
                      <span>Extracting fields via GenAI...</span>
                    </>
                  ) : (
                    <>
                      <FileText size={18} />
                      <span>Run Structured Extraction</span>
                    </>
                  )}
                </button>
              </div>

              {/* Right Column: AI Extraction Review Panel */}
              <div className="card-panel">
                <h3 style={{ marginBottom: '8px' }}>2. AI Structured Review</h3>
                
                {!extractedForm && !isExtracting && (
                  <div style={{ 
                    display: 'flex', 
                    flexDirection: 'column', 
                    alignItems: 'center', 
                    justifyContent: 'center', 
                    height: '80%', 
                    color: 'var(--text-light)',
                    gap: '12px',
                    textAlign: 'center'
                  }}>
                    <Info size={40} style={{ strokeWidth: 1.5 }} />
                    <p style={{ maxWidth: '300px' }}>
                      Run AI Structured Extraction on the left to pre-fill the review form.
                    </p>
                  </div>
                )}

                {isExtracting && (
                  <div style={{ 
                    display: 'flex', 
                    flexDirection: 'column', 
                    alignItems: 'center', 
                    justifyContent: 'center', 
                    height: '80%', 
                    gap: '16px'
                  }}>
                    <div className="spinner spinner-large" />
                    <p style={{ fontWeight: 500, color: 'var(--text-muted)' }}>
                      Analyzing claim details & validating structured fields...
                    </p>
                  </div>
                )}

                {extractedForm && (
                  <form onSubmit={handleSaveClaim} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    
                    {/* Policy Number */}
                    <div className="form-group">
                      <label className="form-label">
                        <span>Policy Number</span>
                        <span className={`field-status ${extractionTracker.policyNumber}`}>
                          {extractionTracker.policyNumber === 'extracted' ? 'AI Extracted' : 'Missing'}
                        </span>
                      </label>
                      <input 
                        type="text"
                        className={`form-input ${formErrors.policyNumber ? 'error' : ''}`}
                        value={extractedForm.policyNumber || ''}
                        onChange={(e) => handleFormChange('policyNumber', e.target.value)}
                        placeholder="e.g. PA-987654321"
                      />
                      {formErrors.policyNumber && <span style={{ fontSize: '0.75rem', color: 'var(--danger)' }}>{formErrors.policyNumber}</span>}
                    </div>

                    {/* Incident Date */}
                    <div className="form-group">
                      <label className="form-label">
                        <span>Incident Date</span>
                        <span className={`field-status ${extractionTracker.incidentDate}`}>
                          {extractionTracker.incidentDate === 'extracted' ? 'AI Extracted' : 'Missing'}
                        </span>
                      </label>
                      <input 
                        type="text"
                        className={`form-input ${formErrors.incidentDate ? 'error' : ''}`}
                        value={extractedForm.incidentDate || ''}
                        onChange={(e) => handleFormChange('incidentDate', e.target.value)}
                        placeholder="YYYY-MM-DD"
                      />
                      {formErrors.incidentDate && <span style={{ fontSize: '0.75rem', color: 'var(--danger)' }}>{formErrors.incidentDate}</span>}
                    </div>

                    {/* Claim Type */}
                    <div className="form-group">
                      <label className="form-label">
                        <span>Claim Type</span>
                        <span className={`field-status ${extractionTracker.claimType}`}>
                          {extractionTracker.claimType === 'extracted' ? 'AI Extracted' : 'Missing'}
                        </span>
                      </label>
                      <input 
                        type="text"
                        className="form-input"
                        value={extractedForm.claimType || ''}
                        onChange={(e) => handleFormChange('claimType', e.target.value)}
                        placeholder="e.g. Collision, Theft, Windstorm"
                      />
                    </div>

                    {/* Location */}
                    <div className="form-group">
                      <label className="form-label">
                        <span>Location</span>
                        <span className={`field-status ${extractionTracker.location}`}>
                          {extractionTracker.location === 'extracted' ? 'AI Extracted' : 'Missing'}
                        </span>
                      </label>
                      <input 
                        type="text"
                        className="form-input"
                        value={extractedForm.location || ''}
                        onChange={(e) => handleFormChange('location', e.target.value)}
                        placeholder="e.g. Austin, TX"
                      />
                    </div>

                    {/* Description */}
                    <div className="form-group">
                      <label className="form-label">
                        <span>Incident Description *</span>
                        <span className="field-status extracted">Required</span>
                      </label>
                      <textarea 
                        className={`form-input ${formErrors.description ? 'error' : ''}`}
                        rows={4}
                        value={extractedForm.description}
                        onChange={(e) => handleFormChange('description', e.target.value)}
                        placeholder="Provide details about the accident/loss event..."
                        required
                      />
                      {formErrors.description && <span style={{ fontSize: '0.75rem', color: 'var(--danger)' }}>{formErrors.description}</span>}
                    </div>

                    <div style={{ display: 'flex', gap: '12px', marginTop: '10px' }}>
                      <button 
                        type="button" 
                        className="btn btn-secondary" 
                        style={{ flex: 1 }}
                        onClick={() => setExtractedForm(null)}
                      >
                        Cancel
                      </button>
                      <button 
                        type="submit" 
                        className="btn btn-primary" 
                        style={{ flex: 2 }}
                        disabled={isSaving}
                      >
                        {isSaving ? (
                          <>
                            <div className="spinner" />
                            <span>Saving to H2...</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 size={18} />
                            <span>Confirm & Persist Claim</span>
                          </>
                        )}
                      </button>
                    </div>

                  </form>
                )}

              </div>

            </div>
          )}

          {/* VIEW 2: CLAIMS LIST TABLE */}
          {currentView === 'dashboard' && (
            <div className="card-panel" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              
              {/* Toolbar Controls */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
                
                {/* Search Bar */}
                <div style={{ position: 'relative', width: '300px' }}>
                  <Search size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-light)' }} />
                  <input 
                    type="text" 
                    className="form-input" 
                    placeholder="Search by policy, details..." 
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    style={{ paddingLeft: '40px' }}
                  />
                </div>

                {/* Filters */}
                <div style={{ display: 'flex', gap: '8px' }}>
                  {(['ALL', 'NEW', 'REVIEWED'] as const).map(f => (
                    <button
                      key={f}
                      className={`btn ${statusFilter === f ? 'btn-primary' : 'btn-secondary'}`}
                      style={{ padding: '8px 16px', fontSize: '0.85rem' }}
                      onClick={() => setStatusFilter(f)}
                    >
                      {f}
                    </button>
                  ))}
                </div>

              </div>

              {/* Table List */}
              <div className="table-container">
                <table className="premium-table">
                  <thead>
                    <tr>
                      <th>Policy Number</th>
                      <th>Incident Date</th>
                      <th>Claim Type</th>
                      <th>Location</th>
                      <th>Status</th>
                      <th>Created At</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredClaims.length === 0 ? (
                      <tr>
                        <td colSpan={7} style={{ textAlign: 'center', padding: '40px', color: 'var(--text-light)' }}>
                          No claims matched the query.
                        </td>
                      </tr>
                    ) : (
                      filteredClaims.map(c => (
                        <tr key={c.id}>
                          <td style={{ fontWeight: 600 }}>{c.policyNumber || 'N/A'}</td>
                          <td>{c.incidentDate || 'N/A'}</td>
                          <td>{c.claimType || 'N/A'}</td>
                          <td>{c.location || 'N/A'}</td>
                          <td>
                            <span className={`badge ${
                              c.status === 'REVIEWED' ? 'badge-success' : 'badge-primary'
                            }`}>
                              {c.status}
                            </span>
                          </td>
                          <td style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                            {new Date(c.createdAt).toLocaleString()}
                          </td>
                          <td>
                            <button 
                              className="btn btn-secondary" 
                              style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                              onClick={() => setActiveClaim(c)}
                            >
                              <Eye size={14} />
                              <span>View Details</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

            </div>
          )}

        </div>
      </main>

      {/* Claim Detail Modal/Popup Dialog */}
      {activeClaim && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.6)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 200
        }}>
          <div className="card-panel" style={{ width: '100%', maxWidth: '600px', display: 'flex', flexDirection: 'column', gap: '20px', position: 'relative' }}>
            <button 
              className="theme-toggle" 
              style={{ position: 'absolute', top: '16px', right: '16px' }}
              onClick={() => setActiveClaim(null)}
            >
              <X size={16} />
            </button>

            <h2 style={{ fontSize: '1.4rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '12px' }}>
              Claim Record Details
            </h2>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', fontSize: '0.95rem' }}>
              <div>
                <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.8rem', fontWeight: 600 }}>POLICY NUMBER</span>
                <strong>{activeClaim.policyNumber || 'N/A'}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.8rem', fontWeight: 600 }}>INCIDENT DATE</span>
                <strong>{activeClaim.incidentDate || 'N/A'}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.8rem', fontWeight: 600 }}>CLAIM TYPE</span>
                <strong>{activeClaim.claimType || 'N/A'}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.8rem', fontWeight: 600 }}>LOCATION</span>
                <strong>{activeClaim.location || 'N/A'}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.8rem', fontWeight: 600 }}>STATUS</span>
                <span className={`badge ${activeClaim.status === 'REVIEWED' ? 'badge-success' : 'badge-primary'}`}>
                  {activeClaim.status}
                </span>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.8rem', fontWeight: 600 }}>CREATED AT</span>
                <span>{new Date(activeClaim.createdAt).toLocaleString()}</span>
              </div>
            </div>

            <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '16px' }}>
              <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '4px' }}>CLAIM DESCRIPTION</span>
              <p style={{ fontSize: '0.95rem', lineHeight: '1.5', whiteSpace: 'pre-line' }}>{activeClaim.description}</p>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '10px' }}>
              <button className="btn btn-primary" onClick={() => setActiveClaim(null)}>
                Close Details
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification Popups */}
      <div className="toast-container">
        {toasts.map(t => (
          <div 
            key={t.id} 
            className={`toast ${t.type === 'error' ? 'toast-error' : 'toast-success'}`}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {t.type === 'error' ? (
                <AlertTriangle size={16} style={{ color: 'var(--danger)' }} />
              ) : (
                <CheckCircle2 size={16} style={{ color: 'var(--success)' }} />
              )}
              <span style={{ fontSize: '0.9rem', fontWeight: 500 }}>{t.message}</span>
            </div>
            <button 
              style={{ background: 'none', border: 'none', color: 'var(--text-light)', cursor: 'pointer' }}
              onClick={() => setToasts(prev => prev.filter(item => item.id !== t.id))}
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>

    </div>
  );
}
