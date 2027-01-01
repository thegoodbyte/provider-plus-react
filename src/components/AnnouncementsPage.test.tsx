jest.mock('./EmailSafetySettings', () => () => null);
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AnnouncementsPage, { announcementTiming } from "./AnnouncementsPage";
import { api, announcementsApi, communicationsApi } from "../services/api";
jest.mock("../services/api", () => ({
  api: { post: jest.fn().mockResolvedValue({data:{retreat:null,message:'No upcoming retreat is available for an example.'}}) },
  announcementsApi: {
    get: jest.fn(),
    sendTest: jest.fn(),
    setRuleActive: jest.fn(),
    save: jest.fn(),
    prepare: jest.fn(),
    changeMode: jest.fn(),
    applyDefaults: jest.fn(),
    restoreDefaults: jest.fn(),
    generate: jest.fn(),
    setEnabled: jest.fn(),
    preview: jest.fn(),
    updateDelivery: jest.fn(),
  },
  communicationsApi: {
    getTemplates: jest.fn(),
    getSentEmail: jest.fn(),
    getSentEmails: jest.fn(),
  },
}));
const template = {
  _id: "template",
  name: "Thank you for participating",
  language: "pl",
  subject: "Thank you",
  bodyText: "Hello {{client.firstName}}",
  attachmentAssetIds: ["pdf-1", "pdf-2", "pdf-3"],
};
const rule = {
  _id: "rule",
  title: template.name,
  days: 3,
  timing: "after_end",
  sendTime: "09:00",
  emailTemplateId: template,
  useRecipientLanguage: true,
  active: true,
  scheduledFor: "2026-10-10T07:00:00Z",
};
const data = {
  rules: [rule],
  settings: { enabled: false },
  deliveries: [],
  worker: null,
};
const mount = (retreatId?: string) =>
  render(
    <MemoryRouter>
      <AnnouncementsPage retreatId={retreatId} />
    </MemoryRouter>,
  );
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});
beforeEach(() => {
  jest.clearAllMocks();
  // resetMocks clears factory implementations before every test. The real
  // debounced preview always returns a promise, including on slow CI workers.
  (api.post as jest.Mock).mockResolvedValue({ data: { retreat: null, message: "No upcoming retreat is available for an example." } });
  (announcementsApi.get as jest.Mock).mockResolvedValue({ data });
  (communicationsApi.getTemplates as jest.Mock).mockResolvedValue({
    data: [template],
  });
  (announcementsApi.save as jest.Mock).mockResolvedValue({ data: rule });
});
it("walks through the post-retreat wizard and saves without sending or enabling automation", async () => {
  mount();
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "+ Add announcement" }),
    ).toBeEnabled(),
  );
  fireEvent.click(screen.getByRole("button", { name: "+ Add announcement" }));
  await screen.findByText("No upcoming retreat is available for an example.");
  fireEvent.change(screen.getByLabelText("Before or after"), {
    target: { value: "after_end" },
  });
  fireEvent.change(screen.getByLabelText("Number of days"), {
    target: { value: "7" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  fireEvent.change(screen.getByLabelText("Email template"), {
    target: { value: "template" },
  });
  expect(
    screen.getByLabelText("Use each recipient’s preferred language"),
  ).toBeChecked();
  expect(
    screen.getByText("Template preview · 3 attachments"),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  expect(
    screen.getByText(/7 days after the retreat ends at 09:00/),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Save announcement" }));
  await waitFor(() =>
    expect(announcementsApi.save).toHaveBeenCalledWith(
      undefined,
      undefined,
      expect.objectContaining({
        timing: "after_end",
        days: 7,
        useRecipientLanguage: true,
        emailTemplateId: "template",
      }),
    ),
  );
  expect(announcementsApi.setEnabled).not.toHaveBeenCalled();
});
it("edits one retreat and supports forcing the selected template language", async () => {
  mount("retreat");
  fireEvent.click(
    await screen.findByRole("button", { name: "Edit announcement" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  fireEvent.click(
    screen.getByLabelText("Use each recipient’s preferred language"),
  );
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  fireEvent.click(screen.getByRole("button", { name: "Save announcement" }));
  await waitFor(() =>
    expect(announcementsApi.save).toHaveBeenCalledWith(
      "retreat",
      "rule",
      expect.objectContaining({ useRecipientLanguage: false }),
    ),
  );
});
it("shows the actual date even before any recipients exist", async () => {
  mount("retreat");
  expect(await screen.findByText(/Send date: 10 Oct 2026/)).toBeInTheDocument();
  expect(screen.getByText(/Cron not enabled yet/)).toBeInTheDocument();
});
it("shows custom versus default timing and confirms before restoring defaults", async () => {
  const customizedData = {
    ...data,
    rules: [
      {
        ...rule,
        sendTime: "12:05",
        sourceRuleId: "default-rule",
        differsFromDefault: true,
        defaultRule: {
          ...rule,
          title: "Global payment due",
          sendTime: "13:05",
        },
      },
    ],
  };
  (announcementsApi.get as jest.Mock).mockResolvedValue({
    data: customizedData,
  });
  (announcementsApi.restoreDefaults as jest.Mock).mockResolvedValue({
    data: {},
  });
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
  mount("retreat");
  expect(
    await screen.findByText("Customized from the global default"),
  ).toBeInTheDocument();
  const difference = screen.getByText(
    "Customized from the global default",
  ).parentElement;
  const comparisonText = difference?.textContent?.replace(/\s+/g, " ");
  expect(comparisonText).toContain("Retreat: 3 days after the retreat ends at 12:05");
  expect(comparisonText).toContain("Default: 3 days after the retreat ends at 13:05");
  fireEvent.click(screen.getByRole("button", { name: "Add missing defaults" }));
  await waitFor(() =>
    expect(announcementsApi.applyDefaults).toHaveBeenCalledWith("retreat"),
  );
  fireEvent.click(screen.getByRole("button", { name: "Restore defaults" }));
  expect(confirm).toHaveBeenCalled();
  await waitFor(() =>
    expect(announcementsApi.restoreDefaults).toHaveBeenCalledWith("retreat"),
  );
  confirm.mockRestore();
});
it("shows failures and safe retry controls, with no automatic retry for uncertain delivery", async () => {
  (announcementsApi.get as jest.Mock).mockResolvedValue({
    data: {
      ...data,
      deliveries: [
        {
          _id: "failed",
          ruleId: "rule",
          title: "Missing translation",
          status: "failed",
          scheduledFor: rule.scheduledFor,
          lastError: "Missing CZ translation",
          history: [],
        },
        {
          _id: "uncertain",
          ruleId: "rule",
          title: "Interrupted",
          status: "uncertain",
          scheduledFor: rule.scheduledFor,
          history: [],
        },
      ],
    },
  });
  mount("retreat");
  fireEvent.click(
    await screen.findByRole("button", { name: "Needs attention (2)" }),
  );
  expect(screen.getByText("Missing CZ translation")).toBeInTheDocument();
  expect(
    screen.getAllByRole("button", { name: "Retry delivery" }),
  ).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Retry delivery" }));
  await waitFor(() =>
    expect(announcementsApi.updateDelivery).toHaveBeenCalledWith(
      "failed",
      "retry",
    ),
  );
});
it("shows load failures instead of claiming there are no announcements", async () => {
  (announcementsApi.get as jest.Mock).mockRejectedValue(new Error("offline"));
  mount();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Could not load announcements",
  );
  expect(
    screen.queryByText("Your timeline starts here"),
  ).not.toBeInTheDocument();
});
it.each([
  ["before_start", "Arrival day"],
  ["after_end", "Departure day"],
])("uses plain language for day zero: %s", (timing, expected) => {
  expect(announcementTiming({ days: 0, timing: timing as any })).toBe(expected);
});

it('sends an explicit announcement test using the selected participant, without enabling the retreat', async () => {
  (announcementsApi.get as jest.Mock).mockResolvedValue({ data: { ...data, testRecipients: [{ bookingId: 'booking', name: 'Anna', language: 'pl' }] } });
  (announcementsApi.sendTest as jest.Mock).mockResolvedValue({ data: { status: 'sent', recipient: ['info@ibogaspirit.cz'] } });
  mount('retreat');
  fireEvent.change(await screen.findByLabelText('Sample participant'), { target: { value: 'booking' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send test to safety inbox' }));
  await waitFor(() => expect(announcementsApi.sendTest).toHaveBeenCalledWith('rule', 'booking'));
  expect(await screen.findByText(/Test email sent to info@ibogaspirit.cz/)).toBeInTheDocument();
  expect(announcementsApi.setEnabled).not.toHaveBeenCalled();
});

it('shows skipped recipients in setup and links to their history', async () => {
  (announcementsApi.get as jest.Mock).mockResolvedValue({ data: { ...data, deliveries: [{
    _id: 'skipped', ruleId: 'rule', status: 'skipped', title: 'Welcome',
    scheduledFor: rule.scheduledFor, lastError: 'Scheduled time passed before this recipient was added.',
    history: [],
  }] } });
  mount('retreat');
  expect(await screen.findByText(/1 skipped recipients/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'View skipped recipients' }));
  expect(screen.getByText('Scheduled time passed before this recipient was added.')).toBeInTheDocument();
});

it('combines template search and language filtering and preserves the saved choice', async () => {
  (communicationsApi.getTemplates as jest.Mock).mockResolvedValue({ data: [
    template,
    { ...template, _id: 'english', language: 'en', name: 'Welcome', subject: 'Arrival details' },
    { ...template, _id: 'czech', language: 'cs', name: 'Welcome CZ', subject: 'Arrival details' },
    { ...template, _id: 'czech-alias', language: 'cz', name: 'Welcome CZ alias', subject: 'Arrival details' },
    { ...template, _id: 'hidden', active: false, name: 'Hidden template' },
  ] });
  mount('retreat');
  fireEvent.click(await screen.findByRole('button', { name: 'Edit announcement' }));
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(screen.queryByRole('option', { name: /Hidden template/ })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Search email templates'), { target: { value: ' ARRIVAL ' } });
  fireEvent.change(screen.getByLabelText('Template language'), { target: { value: 'cz' } });
  expect(screen.getByRole('option', { name: 'Welcome CZ (CS)' })).toBeInTheDocument();
  expect(screen.getByRole('option', { name: 'Welcome CZ alias (CZ)' })).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: 'Welcome (EN)' })).not.toBeInTheDocument();
  expect(screen.getByLabelText('Email template')).toHaveValue('template');
  expect(screen.getByRole('status')).toHaveTextContent('2 matching email templates');
  fireEvent.change(screen.getByLabelText('Email template'), { target: { value: 'czech' } });
  fireEvent.change(screen.getByLabelText('Search email templates'), { target: { value: 'no such template' } });
  expect(screen.getByRole('status')).toHaveTextContent('No email templates match');
  expect(screen.getByLabelText('Email template')).toHaveValue('czech');
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save announcement' }));
  await waitFor(() => expect(announcementsApi.save).toHaveBeenCalledWith('retreat', 'rule', expect.objectContaining({
    emailTemplateId: 'czech', useRecipientLanguage: true,
  })));
  fireEvent.click(await screen.findByRole('button', { name: '+ Add announcement' }));
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(screen.getByLabelText('Search email templates')).toHaveValue('');
  expect(screen.getByLabelText('Template language')).toHaveValue('');
  fireEvent.change(screen.getByLabelText('Search email templates'), { target: { value: 'welcome cz alias' } });
  expect(screen.getByRole('status')).toHaveTextContent('1 matching email template.');
});

it('shows missing translations and saves only explicitly selected future emails without enabling delivery', async () => {
  const coverage = [{_id:'trip',retreatCode:'TRIP',startDate:'2027-01-15',enabled:false,count:0,
    available:[{ruleId:'rule',at:'2027-01-25T10:00:00Z'},{ruleId:'test',at:'2027-01-26T10:00:00Z'}]}];
  (announcementsApi.get as jest.Mock).mockResolvedValue({data:{...data,coverage,rules:[rule,{...rule,_id:'test',title:'Test'}]}});
  (announcementsApi.prepare as jest.Mock).mockResolvedValue({});
  mount();
  const save = await screen.findByRole('button',{name:'Save paused schedule'});
  expect(save).toBeDisabled();
  expect(screen.getAllByText(/Missing translations: Czech, English/)).toHaveLength(2);
  fireEvent.click(screen.getByRole('checkbox',{name:/^Thank you for participating/}));
  fireEvent.click(save);
  await screen.findByText(/Schedule saved and paused/);
  expect(announcementsApi.prepare).toHaveBeenCalledWith('trip',['rule']);
  expect(announcementsApi.setEnabled).not.toHaveBeenCalled();
  expect(screen.getByText('Review schedule and enable sending')).toHaveAttribute('href','/admin/retreats/trip/announcements');
});

it("shows inherited dates and requires confirmation before changing a retreat", async () => {
  (announcementsApi.get as jest.Mock).mockResolvedValue({data:{
    ...data, mode:'inherit', automation:{enabled:false,paused:false},
    inherited:[{ruleId:'source',title:'Arrival reminder',past:true,at:rule.scheduledFor}]
  }});
  mount('retreat');
  expect(await screen.findByText('Arrival reminder')).toBeVisible();
  expect(screen.getByText(/Past date/)).toBeVisible();
  expect(screen.queryByText('+ Add announcement')).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'Customize'}));
  expect(screen.getByText(/starts paused/)).toBeVisible();
  expect(announcementsApi.changeMode).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Confirm'}));
  await waitFor(()=>expect(announcementsApi.changeMode).toHaveBeenCalledWith('retreat','custom'));
});
