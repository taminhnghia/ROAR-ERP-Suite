import { AiRecord } from '../../../types/erp';

export interface BuiltinAiAgent {
  id: string;
  title: string;
  description: string;
  avatarKey: 'ai' | 'livechat';
  skills: string[];
  systemPrompt: string;
  isBuiltin: true;
}

export interface BuiltinAiSkill {
  id: string;
  title: string;
  description: string;
  isBuiltin: true;
}

export interface BuiltinAiTool {
  id: string;
  title: string;
  modelName: string;
  toolType: string;
  usageType: string;
  availableInMcp: boolean;
  readonlyTool: boolean;
  useInAi: boolean;
  codeSnippet: string;
  helpText: string;
  notes: string;
  isBuiltin: true;
}

export interface BuiltinAiPrompt {
  id: string;
  title: string;
  taskLabel: string;
  agentName: string;
  systemPrompt: string;
  isBuiltin: true;
}

export const TOOL_ACTION_TYPES = [
  'Cập nhật bản ghi',
  'Tạo bản ghi',
  'Sao chép bản ghi',
  'Tạo hoạt động',
  'Send Message',
  'Thêm Người theo dõi',
  'Xoá người theo dõi',
  'Thực thi mã',
  'Gửi thông báo webhook',
];

export const BUILTIN_AI_AGENTS: BuiltinAiAgent[] = [
  {
    id: 'builtin-agent-roar-ai',
    title: 'ROAR AI',
    description: "I'm your ROAR sidekick for most day-to-day tasks.",
    avatarKey: 'ai',
    skills: [
      'Shape View',
      'Search Database',
      'Update Records',
      'Create Records',
      'Accounting Report Analysis',
      'Accounting',
      'Build Automation',
    ],
    systemPrompt:
      'Bạn là ROAR AI — trợ lý doanh nghiệp thông minh trong hệ thống ROAR ERP. Hãy hỗ trợ người dùng tra cứu nghiệp vụ, phân tích báo cáo tài chính/bán hàng, tối ưu quy trình và đề xuất hành động cụ thể bằng tiếng Việt.',
    isBuiltin: true,
  },
  {
    id: 'builtin-agent-website-builder',
    title: 'Website Builder',
    description: 'I edit your website pages: text, layout, sections, and styling.',
    avatarKey: 'ai',
    skills: [
      'Search Database',
      'Customize Website',
      'Build Full Page',
      'Website JavaScript',
      'Webforms',
      'Customize eCommerce Pages',
    ],
    systemPrompt:
      'Bạn là Website Builder AI — chuyên gia thiết kế nội dung, bố cục trang web, CSS, SEO và tối ưu chuyển đổi cho website thương mại điện tử.',
    isBuiltin: true,
  },
  {
    id: 'builtin-agent-livechat',
    title: 'Live Chat AI Agent',
    description: 'I handle visitor conversations through live chat.',
    avatarKey: 'livechat',
    skills: ['Search Database', 'Create Lead (Livechat)'],
    systemPrompt:
      'Bạn là Live Chat AI Agent — nhân viên tư vấn trực tuyến thân thiện, trả lời nhanh câu hỏi khách hàng và khéo léo thu thập nhu cầu để tạo khách hàng tiềm năng (lead).',
    isBuiltin: true,
  },
  {
    id: 'builtin-agent-audit-reviewer',
    title: 'Audit Reviewer',
    description: "Independently reviews one audit check's evidence and conclusion.",
    avatarKey: 'ai',
    skills: ['Search Database', 'Accounting Report Analysis', 'Accounting Audit Evidence'],
    systemPrompt:
      'Bạn là Audit Reviewer — chuyên gia kiểm toán độc lập, chuyên rà soát bằng chứng kế toán, tính hợp lý của số liệu và đánh giá kết luận kiểm toán.',
    isBuiltin: true,
  },
  {
    id: 'builtin-agent-marketing',
    title: 'Marketing Campaign Builder',
    description: 'Create your marketing campaigns.',
    avatarKey: 'ai',
    skills: [
      'Search Database',
      'Update Records',
      'Create Records',
      'Campaign Activities Sorter',
      'Check For Module Availability',
      'Campaign Step Deletion',
      'Campaign Design Examples',
      'Campaign Action Steps',
      'Campaign CRM Targeting',
      'Campaign WhatsApp Steps',
      'Campaign eCommerce Targeting',
      'Campaign SMS Steps',
    ],
    systemPrompt:
      'Bạn là Marketing Campaign Builder — chuyên xây dựng kịch bản chiến dịch marketing đa kênh (Email, SMS, WhatsApp, CRM) với phân khúc khách hàng và thông điệp hấp dẫn.',
    isBuiltin: true,
  },
  {
    id: 'builtin-agent-auditor',
    title: 'Auditor',
    description: 'Investigates one audit check and returns independently reviewed findings.',
    avatarKey: 'ai',
    skills: ['Search Database', 'Accounting Report Analysis', 'Accounting Audit Evidence'],
    systemPrompt:
      'Bạn là Auditor — kiểm toán viên điều tra chi tiết bút toán, chứng từ và đưa ra phát hiện kiểm toán có căn cứ rõ ràng.',
    isBuiltin: true,
  },
  {
    id: 'builtin-agent-social-livechat',
    title: 'Social Live Chat AI Agent',
    description: 'Handles social media user conversations through live chat.',
    avatarKey: 'ai',
    skills: ['AI: Social Live Chat Add Human Operator'],
    systemPrompt:
      'Bạn là Social Live Chat AI Agent — hỗ trợ khách hàng trên các kênh mạng xã hội, xử lý câu hỏi ngắn gọn và chuyển tiếp nhân viên hỗ trợ khi cần.',
    isBuiltin: true,
  },
];

export const BUILTIN_AI_SKILLS: BuiltinAiSkill[] = [
  { id: 'sk-1', title: 'Shape View', description: 'Supports interpretation of a user query to open the appropriate ROAR view with a set of tools necessary to perform the search.', isBuiltin: true },
  { id: 'sk-2', title: 'Search Database', description: 'Collection of tools to retrieve information about models and records', isBuiltin: true },
  { id: 'sk-3', title: 'Update Records', description: 'Allows to update records', isBuiltin: true },
  { id: 'sk-4', title: 'Create Records', description: 'Allows to create records', isBuiltin: true },
  { id: 'sk-5', title: 'Accounting Report Analysis', description: 'Read-only report analysis for balances, performance, cash flow, ledgers, aging, taxes and comparisons. Provides discovery, values and drill-down.', isBuiltin: true },
  { id: 'sk-6', title: 'Accounting', description: 'Entry point for user-facing accounting questions, reports and audit working files. Report figures also require Accounting Report Analysis; supporting record queries require Search Database.', isBuiltin: true },
  { id: 'sk-7', title: 'Accounting Audit Evidence', description: "Read native audit instructions and action hints, select this session's working file and interpret accounting evidence.", isBuiltin: true },
  { id: 'sk-8', title: 'Create Lead (Livechat)', description: 'Lets the Livechat agent register a lead from a website visitor conversation. Reserved for the Livechat flow: do not equip this skill on other agents — its lead creation runs without a confirmation card, which only makes sense in front of an anonymous visitor.', isBuiltin: true },
  { id: 'sk-9', title: 'Customize Website', description: 'Tools for editing website pages: building blocks, web scraping, HTML insertion, and custom CSS.', isBuiltin: true },
  { id: 'sk-10', title: 'Build Full Page', description: 'Design direction, brand kit and page creation workflow for full-page builds: a new page, an empty page, or a redesign of a whole page or of the site look. Load it before you compose the HTML of a whole page.', isBuiltin: true },
  { id: 'sk-11', title: 'Website JavaScript', description: 'Rules and backend route documentation for adding JavaScript to a page. Load this skill before putting any <script> tag in an action.', isBuiltin: true },
  { id: 'sk-12', title: 'Webforms', description: 'Rules and tools for website forms: any form whose submission runs a backend action. Load BEFORE creating, editing, restyling, rewiring or removing any form on a page.', isBuiltin: true },
  { id: 'sk-13', title: 'eCommerce Style', description: 'Tools to restyle the shop and product pages of the eCommerce.', isBuiltin: true },
  { id: 'sk-14', title: 'Customize eCommerce Pages', description: 'Rules and the options tools for the /shop and /product pages: load it whenever the page context says it is an eCommerce page.', isBuiltin: true },
  { id: 'sk-15', title: 'Build Automation', description: 'Create and update persistent automations for actions you should perform later, repeatedly or in response to record event. This skill requires the Search Records, Create Records and Update Records skills.', isBuiltin: true },
  { id: 'sk-16', title: 'AI: Social Live Chat Add Human Operator', description: 'Contacting an operator', isBuiltin: true },
  { id: 'sk-17', title: 'Campaign Activities Sorter', description: 'Tool to sort the marketing campaign activities.', isBuiltin: true },
  { id: 'sk-18', title: 'Check For Module Availability', description: 'Tool to check whether a given module is installed.', isBuiltin: true },
  { id: 'sk-19', title: 'Campaign Step Deletion', description: 'Tool to remove a step from a marketing campaign while keeping the workflow connected.', isBuiltin: true },
  { id: 'sk-20', title: 'Campaign Design Examples', description: 'Examples of well-formed marketing campaigns, as evidence of what valid structure and a sensible size look like. Load when designing a new campaign or deciding how many steps one should have.', isBuiltin: true },
  { id: 'sk-21', title: 'Campaign Action Steps', description: 'Rules for campaign steps that change the record itself rather than sending something: setting a priority, a stage or a field value, adding or removing a tag, scheduling a call or an activity for a salesperson.', isBuiltin: true },
  { id: 'sk-22', title: 'Campaign CRM Targeting', description: 'Rules for campaigns targeting crm.lead: telling leads from opportunities, the fields to enrol and deduplicate on.', isBuiltin: true },
  { id: 'sk-23', title: 'Campaign WhatsApp Steps', description: 'Rules for WhatsApp steps in a marketing campaign: the whatsapp activity type, its template, and the whatsapp trigger types.', isBuiltin: true },
  { id: 'sk-24', title: 'Campaign eCommerce Targeting', description: 'Rules for campaigns aimed at orders, purchases or customers who bought something, rather than at people directly.', isBuiltin: true },
  { id: 'sk-25', title: 'Campaign SMS Steps', description: 'Rules for SMS steps in a marketing campaign: the sms activity type, its mailing, and the sms trigger types.', isBuiltin: true },
];

const mkTool = (
  idx: number,
  title: string,
  modelName = 'AI Tool',
  availableInMcp = false,
  readonlyTool = false,
  codeSnippet?: string
): BuiltinAiTool => ({
  id: `tl-${idx}`,
  title,
  modelName,
  toolType: 'Thực thi mã',
  usageType: 'Tác vụ phía máy chủ',
  availableInMcp,
  readonlyTool,
  useInAi: true,
  codeSnippet:
    codeSnippet ||
    `ai['result'] = record._${title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')}(params)`,
  helpText: `Tác vụ phía máy chủ cho công cụ "${title}" trên mô hình ${modelName}.`,
  notes: '',
  isBuiltin: true,
});

export const BUILTIN_AI_TOOLS: BuiltinAiTool[] = [
  mkTool(1, 'AI Tool: Add Tags', 'Tài liệu', false, false, "ai['result'] = record._ai_action_add_tags(tag_names)"),
  mkTool(2, 'AI Tool: Adjust Search'),
  mkTool(3, 'AI Tool: Apply Brand Kit'),
  mkTool(4, 'AI Tool: Apply HTML to Page'),
  mkTool(5, 'AI Tool: Assign Emission Factors to Emission Line', 'Báo cáo phát thải carbon ESG'),
  mkTool(6, 'AI Tool: Check Module Installed'),
  mkTool(7, 'AI Tool: Compute Date'),
  mkTool(8, 'AI Tool: Compute Report Measures'),
  mkTool(9, 'AI Tool: Continue Session'),
  mkTool(10, 'AI Tool: Create Audit Working File'),
  mkTool(11, 'AI Tool: Create Livechat Lead', 'Lead'),
  mkTool(12, 'AI Tool: Create Page'),
  mkTool(13, 'AI Tool: Create Records', 'AI Tool', true, false, "ai['result'] = env[model].create(values_list)"),
  mkTool(14, 'AI Tool: Create or Update Automation'),
  mkTool(15, 'AI Tool: Delete Step'),
  mkTool(16, 'AI Tool: Describe Accounting Report'),
  mkTool(17, 'AI Tool: Edit Website Menus'),
  mkTool(18, 'AI Tool: Expand Accounting Report Line'),
  mkTool(19, 'AI Tool: Fetch Website Styles'),
  mkTool(20, 'AI Tool: Generate an Image'),
  mkTool(21, 'AI Tool: Get Accounting Report Values'),
  mkTool(22, 'AI Tool: Get Audit Check Action Detail'),
  mkTool(23, 'AI Tool: Get Backend Route Docs'),
  mkTool(24, 'AI Tool: Get Emission Factor', 'Báo cáo phát thải carbon ESG'),
  mkTool(25, 'AI Tool: Get Emission Sources', 'Báo cáo phát thải carbon ESG'),
  mkTool(26, 'AI Tool: Get Fields', 'AI Tool', true, true, "ai['result'] = env[model].fields_get()"),
  mkTool(27, 'AI Tool: Get Livechat Lead creation parameters', 'Lead'),
  mkTool(28, 'AI Tool: Get Menu Details'),
  mkTool(29, 'AI Tool: Get Menus'),
  mkTool(30, 'AI Tool: Get Models', 'AI Tool', true, true, "ai['result'] = env['ir.model'].search_read([], ['model', 'name'])"),
  mkTool(31, 'AI Tool: Get Page HTML'),
  mkTool(32, 'AI Tool: Get Site Profile'),
  mkTool(33, 'AI Tool: Search Images'),
  mkTool(34, 'AI Tool: Select Accounting Report Identity'),
  mkTool(35, 'AI Tool: Set Form Action'),
  mkTool(36, 'AI Tool: Set Product Page Options'),
  mkTool(37, 'AI Tool: Set Product Tags'),
  mkTool(38, 'AI Tool: Set Record Field on Page'),
  mkTool(39, 'AI Tool: Set Shop Page Options'),
  mkTool(40, 'AI Tool: Set Website Brief'),
  mkTool(41, 'AI Tool: Set Working Audit File'),
  mkTool(42, 'AI Tool: Sort Steps'),
  mkTool(43, 'AI Tool: Start Session'),
  mkTool(44, 'AI Tool: Update Records', 'AI Tool', true, false, "ai['result'] = env[model].browse(ids).write(values)"),
  mkTool(45, 'AI Tool: Web Search'),
  mkTool(46, 'AI Tool: Write Custom CSS'),
  mkTool(47, 'AI Tool: Write eCommerce Style'),
  mkTool(48, 'AI: Ask User Question'),
  mkTool(49, 'AI: Social Live Chat Add Human Operator', 'Tác nhân AI'),
];

export const BUILTIN_AI_PROMPTS: BuiltinAiPrompt[] = [
  { id: 'pr-1', title: 'Mail/Note Composer', taskLabel: 'Write an email', agentName: 'ROAR AI', systemPrompt: 'Hãy viết một email chuyên nghiệp, súc tích và lịch sự theo yêu cầu của người dùng.', isBuiltin: true },
  { id: 'pr-2', title: 'Record HTML Fields', taskLabel: 'Write in an HTML field', agentName: 'ROAR AI', systemPrompt: 'Soạn nội dung có cấu trúc rõ ràng, dễ đọc (tiêu đề, gạch đầu dòng) để điền vào trường mô tả HTML.', isBuiltin: true },
  { id: 'pr-3', title: 'Text Selector', taskLabel: 'Rewrite content', agentName: 'ROAR AI', systemPrompt: 'Viết lại đoạn văn bản sau cho mạch lạc, chuyên nghiệp và hấp dẫn hơn.', isBuiltin: true },
  { id: 'pr-4', title: 'Chatter Helper', taskLabel: 'Get help on a record', agentName: 'ROAR AI', systemPrompt: 'Tóm tắt trạng thái hồ sơ và gợi ý các bước xử lý tiếp theo.', isBuiltin: true },
  { id: 'pr-5', title: 'File Viewer Helper', taskLabel: 'Get help on a file attachment', agentName: 'ROAR AI', systemPrompt: 'Phân tích và tóm tắt các điểm chính từ nội dung tài liệu đính kèm.', isBuiltin: true },
  { id: 'pr-6', title: 'Mail Template Prompt Evaluator', taskLabel: 'Convert a prompt in an email', agentName: 'ROAR AI', systemPrompt: 'Chuyển đổi yêu cầu thành mẫu email hoàn chỉnh kèm tiêu đề (Subject) và nội dung.', isBuiltin: true },
  { id: 'pr-7', title: 'Ask AI', taskLabel: 'Ask AI for help', agentName: 'ROAR AI', systemPrompt: 'Trả lời câu hỏi của người dùng về vận hành ERP nhanh chóng, chính xác.', isBuiltin: true },
  { id: 'pr-8', title: 'Summarize Voice Transcription', taskLabel: 'Summary Buttons for Voice Transcription Component', agentName: 'ROAR AI', systemPrompt: 'Tóm tắt biên bản ghi âm thành: Ý chính, Quyết định và Việc cần làm.', isBuiltin: true },
  { id: 'pr-9', title: 'Media Manager', taskLabel: 'Generate images inside the media manager', agentName: 'ROAR AI', systemPrompt: 'Gợi ý prompt mô tả hình ảnh thương hiệu chất lượng cao, đúng phong cách doanh nghiệp.', isBuiltin: true },
  { id: 'pr-10', title: 'Product Media Manager', taskLabel: 'Generate images inside the media manager', agentName: 'ROAR AI', systemPrompt: 'Đề xuất ý tưởng ảnh chụp sản phẩm chuyên nghiệp và góc chụp nổi bật.', isBuiltin: true },
  { id: 'pr-11', title: 'Product Chatter Helper', taskLabel: 'Get help on a record', agentName: 'ROAR AI', systemPrompt: 'Tóm tắt thông tin sản phẩm, lợi thế bán hàng và câu hỏi thường gặp.', isBuiltin: true },
  { id: 'pr-12', title: 'Product Variant Media Manager', taskLabel: 'Generate images inside the media manager', agentName: 'ROAR AI', systemPrompt: 'Mô tả hình ảnh phù hợp cho từng biến thể màu sắc/kích thước sản phẩm.', isBuiltin: true },
  { id: 'pr-13', title: 'Product Variant Chatter Helper', taskLabel: 'Get help on a record', agentName: 'ROAR AI', systemPrompt: 'So sánh điểm khác biệt giữa các biến thể sản phẩm để tư vấn khách.', isBuiltin: true },
  { id: 'pr-14', title: 'Website SEO Helper', taskLabel: 'Optimize the SEO of their website pages', agentName: 'ROAR AI', systemPrompt: 'Tối ưu Meta Title, Meta Description và từ khóa SEO chính/phụ cho trang web.', isBuiltin: true },
  { id: 'pr-15', title: 'Website Builder AI', taskLabel: 'Edit a website page', agentName: 'Website Builder', systemPrompt: 'Đề xuất cấu trúc section, headline, CTA và nội dung cho trang web.', isBuiltin: true },
  { id: 'pr-16', title: 'Product Image Media Manager', taskLabel: 'Generate images inside the media manager', agentName: 'ROAR AI', systemPrompt: 'Đề xuất mô tả ảnh nền studio sạch đẹp cho trang chi tiết sản phẩm.', isBuiltin: true },
  { id: 'pr-17', title: 'Website Builder AI (Product)', taskLabel: 'Edit a website page', agentName: 'Website Builder', systemPrompt: 'Thiết kế nội dung trang bán sản phẩm nổi bật giá trị và chuyển đổi cao.', isBuiltin: true },
  { id: 'pr-18', title: 'Website Builder AI (Product Variant)', taskLabel: 'Edit a website page', agentName: 'Website Builder', systemPrompt: 'Viết nội dung mô tả biến thể sản phẩm súc tích, thuyết phục.', isBuiltin: true },
  { id: 'pr-19', title: 'Timesheet Assistant', taskLabel: 'Summarize timesheet suggestions', agentName: 'ROAR AI', systemPrompt: 'Tổng hợp và gợi ý phân bổ giờ làm việc theo dự án/nhiệm vụ.', isBuiltin: true },
  { id: 'pr-20', title: 'Knowledge Article HTML', taskLabel: 'Write a new Knowledge article', agentName: 'ROAR AI', systemPrompt: 'Viết bài hướng dẫn SOP nội bộ rõ ràng theo từng bước thực hiện.', isBuiltin: true },
  { id: 'pr-21', title: 'Helpdesk tickets helper', taskLabel: 'Get help on a record', agentName: 'ROAR AI', systemPrompt: 'Phân loại mức độ ưu tiên và gợi ý phản hồi xử lý ticket hỗ trợ khách hàng.', isBuiltin: true },
  { id: 'pr-22', title: 'Social Post Message', taskLabel: 'Write a social post', agentName: 'ROAR AI', systemPrompt: 'Viết bài đăng mạng xã hội thu hút, kèm hashtag phù hợp và lời kêu gọi hành động.', isBuiltin: true },
  { id: 'pr-23', title: 'Social Media Manager', taskLabel: 'Generate images inside the media manager', agentName: 'ROAR AI', systemPrompt: 'Đề xuất concept hình ảnh truyền thông xã hội bắt mắt.', isBuiltin: true },
  { id: 'pr-24', title: 'Campaign Builder AI', taskLabel: 'Create and edit a marketing campaign', agentName: 'Marketing Campaign Builder', systemPrompt: 'Xây dựng kế hoạch chiến dịch marketing gồm mục tiêu, tệp khách hàng và chuỗi thông điệp.', isBuiltin: true },
];

export function filterAiRecordsByType(records: AiRecord[], type: AiRecord['recordType']): AiRecord[] {
  return records.filter((r) => r.recordType === type);
}
