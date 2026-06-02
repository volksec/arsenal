import { useState } from 'react'
import { Wrench } from 'lucide-react'
import PageHeader from './PageHeader.jsx'
import CvssCalculator from './tools/CvssCalculator.jsx'
import EncoderTool from './tools/EncoderTool.jsx'
import JwtDecoder from './tools/JwtDecoder.jsx'
import HashTool from './tools/HashTool.jsx'
import HeaderAnalyzer from './tools/HeaderAnalyzer.jsx'
import UuidGenerator from './tools/UuidGenerator.jsx'
import CpfGenerator from './tools/CpfGenerator.jsx'
import SslTlsAnalyzer from './tools/SslTlsAnalyzer.jsx'
import ScopeValidator from './tools/ScopeValidator.jsx'
import NucleiTemplates from './tools/NucleiTemplates.jsx'
import AsnLookup from './tools/AsnLookup.jsx'
import GraphQLDiscovery from './tools/GraphQLDiscovery.jsx'
import CodeReview from './tools/CodeReview.jsx'
import TechDetector from './tools/TechDetector.jsx'
import HttpReplayer from './tools/HttpReplayer.jsx'
import WordlistGenerator from './tools/WordlistGenerator.jsx'
import FindingTemplates from './tools/FindingTemplates.jsx'
import WhoisDns from './tools/WhoisDns.jsx'
import CveSearch from './tools/CveSearch.jsx'
import PayloadFuzzer from './tools/PayloadFuzzer.jsx'
import FindingMerger from './tools/FindingMerger.jsx'
import ReportGenerator from './tools/ReportGenerator.jsx'
import ComplianceMapper from './tools/ComplianceMapper.jsx'
import RiskMatrix from './tools/RiskMatrix.jsx'
import TimeTracker from './tools/TimeTracker.jsx'
import HotspotAnalysis from './tools/HotspotAnalysis.jsx'
import FindingHistory from './tools/FindingHistory.jsx'
import BulkExport from './tools/BulkExport.jsx'
import MitreAttack from './tools/MitreAttack.jsx'
import MethodologyChecklists from './tools/MethodologyChecklists.jsx'
import CredentialTracker from './tools/CredentialTracker.jsx'
import EvidenceManager from './tools/EvidenceManager.jsx'
import AttackPathBuilder from './tools/AttackPathBuilder.jsx'
import NetworkServiceTracker from './tools/NetworkServiceTracker.jsx'

const TABS = [
  { id: 'cvss',      label: 'CVSS 3.0 / 3.1 / 4.0' },
  { id: 'enc',       label: 'Encoder/Decoder' },
  { id: 'jwt',       label: 'JWT Decoder' },
  { id: 'hash',      label: 'Hash Generator' },
  { id: 'headers',   label: 'Security Headers' },
  { id: 'ssl',       label: 'SSL/TLS Analyzer' },
  { id: 'scope',     label: 'Scope Validator' },
  { id: 'asn',       label: 'ASN Lookup' },
  { id: 'nuclei',    label: 'Nuclei Templates' },
  { id: 'graphql',   label: 'GraphQL Discovery' },
  { id: 'codereview',label: 'Code Review (AI)' },
  { id: 'techdetect',label: 'Tech Detector' },
  { id: 'httpreplay', label: 'HTTP Replayer' },
  { id: 'wordlist',   label: 'Wordlist Generator' },
  { id: 'templates',  label: 'Finding Templates' },
  { id: 'whoisdns',   label: 'WHOIS / DNS' },
  { id: 'cvesearch',  label: 'CVE Search (NVD)' },
  { id: 'payloadfuzzer', label: 'Payload Fuzzer' },
  { id: 'findingmerger', label: 'Finding Merger' },
  { id: 'reportgen', label: 'Report Generator' },
  { id: 'compliance', label: 'Compliance Mapper' },
  { id: 'riskmatrix', label: 'Risk Matrix' },
  { id: 'timetracker', label: 'Time Tracker' },
  { id: 'hotspots', label: 'Hotspot Analysis' },
  { id: 'history', label: 'Finding History' },
  { id: 'export', label: 'Bulk Export' },
  { id: 'mitre', label: 'MITRE ATT&CK' },
  { id: 'methodology', label: 'Methodology Checklists' },
  { id: 'credentials', label: 'Credential Tracker' },
  { id: 'evidence', label: 'Evidence Manager' },
  { id: 'attackpath', label: 'Attack Path Builder' },
  { id: 'netservices', label: 'Network Services' },
  { id: 'uuid',      label: 'UUID / Random' },
  { id: 'cpf',       label: 'CPF / CNPJ' },
]

export default function Tools() {
  const [tab, setTab] = useState('cvss')

  return (
    <>
      <PageHeader
        icon={Wrench}
        title="Ferramentas"
        subtitle="Utilitários do dia-a-dia: CVSS 3.0/3.1/4.0, encoders, JWT, hashes, headers, SSL/TLS, CPF/CNPJ"
      />

      <div className="card p-2 mb-4 inline-flex flex-wrap gap-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={
              'px-3 py-1.5 text-xs font-medium rounded-md transition-colors ' +
              (tab === t.id
                ? 'bg-cyber-accent text-cyber-bg'
                : 'text-slate-300 hover:bg-cyber-panel')
            }
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'cvss'    && <CvssCalculator />}
      {tab === 'enc'     && <EncoderTool />}
      {tab === 'jwt'     && <JwtDecoder />}
      {tab === 'hash'    && <HashTool />}
      {tab === 'headers' && <HeaderAnalyzer />}
      {tab === 'ssl'     && <SslTlsAnalyzer />}
      {tab === 'scope'   && <ScopeValidator />}
      {tab === 'asn'     && <AsnLookup />}
      {tab === 'nuclei'     && <NucleiTemplates />}
      {tab === 'graphql'    && <GraphQLDiscovery />}
      {tab === 'codereview' && <CodeReview />}
      {tab === 'techdetect' && <TechDetector />}
      {tab === 'httpreplay'  && <HttpReplayer />}
      {tab === 'wordlist'    && <WordlistGenerator />}
      {tab === 'templates'   && <FindingTemplates />}
      {tab === 'whoisdns'    && <WhoisDns />}
      {tab === 'cvesearch'   && <CveSearch />}
      {tab === 'payloadfuzzer' && <PayloadFuzzer />}
      {tab === 'findingmerger' && <FindingMerger />}
      {tab === 'reportgen' && <ReportGenerator />}
      {tab === 'compliance' && <ComplianceMapper />}
      {tab === 'riskmatrix' && <RiskMatrix />}
      {tab === 'timetracker' && <TimeTracker />}
      {tab === 'hotspots' && <HotspotAnalysis />}
      {tab === 'history' && <FindingHistory />}
      {tab === 'export' && <BulkExport />}
      {tab === 'mitre' && <MitreAttack />}
      {tab === 'methodology' && <MethodologyChecklists />}
      {tab === 'credentials' && <CredentialTracker />}
      {tab === 'evidence' && <EvidenceManager />}
      {tab === 'attackpath' && <AttackPathBuilder />}
      {tab === 'netservices' && <NetworkServiceTracker />}
      {tab === 'uuid'       && <UuidGenerator />}
      {tab === 'cpf'        && <CpfGenerator />}
    </>
  )
}
