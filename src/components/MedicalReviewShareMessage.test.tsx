import {render,screen,fireEvent,waitFor,act} from '@testing-library/react';
import MedicalReviewShareMessage from './MedicalReviewShareMessage';
const url='https://review.example.invalid/mrr-145/scoped-secret';const row:any={_id:'r',display_id:145,requestType:'medications_review',clientId:{_id:'c',firstName:'Ewa',lastName:'Franus'},reviewNotes:'DO NOT COPY'};
beforeEach(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:jest.fn().mockResolvedValue(undefined)}}));
it('copies exact label+URL, shares identical text and preserves raw-link copying',async()=>{render(<MedicalReviewShareMessage request={row} url={url}/>);const text=`MRR-145_MEDICATIONS_Ewa.Franus\n${url}`;expect(screen.getByLabelText('WhatsApp message')).toHaveValue(text);fireEvent.click(screen.getByRole('button',{name:'Copy WhatsApp message'}));await waitFor(()=>expect(navigator.clipboard.writeText).toHaveBeenLastCalledWith(text));expect(screen.getByRole('link',{name:'Share via WhatsApp'})).toHaveAttribute('href','https://wa.me/?text='+encodeURIComponent(text));fireEvent.click(screen.getByRole('button',{name:'Copy link'}));await waitFor(()=>expect(navigator.clipboard.writeText).toHaveBeenLastCalledWith(url));});
it('keeps manual copying available after denied or unavailable clipboard, with no false success',async()=>{(navigator.clipboard.writeText as jest.Mock).mockRejectedValue(Error('Denied'));render(<MedicalReviewShareMessage request={row} url={url}/>);fireEvent.click(screen.getByRole('button',{name:'Copy WhatsApp message'}));expect(await screen.findByRole('alert')).toHaveTextContent('Clipboard unavailable');expect(screen.queryByRole('status')).not.toBeInTheDocument();expect(screen.getByLabelText('WhatsApp message')).toHaveFocus();const preview=screen.getByLabelText('WhatsApp message') as HTMLTextAreaElement;expect(preview.selectionEnd-preview.selectionStart).toBe(preview.value.length)});
it('updates names/type/link together on request change and clears stale copy feedback',async()=>{const {rerender}=render(<MedicalReviewShareMessage request={row} url={url}/>);fireEvent.click(screen.getByRole('button',{name:'Copy WhatsApp message'}));await screen.findByRole('status');rerender(<MedicalReviewShareMessage request={{...row,display_id:146,requestType:'liver_panel_review',clientId:{_id:'other',firstName:'Jan',lastName:'Novák'}}} url="https://review.example.invalid/mrr-146/new-secret"/>);expect(screen.queryByRole('status')).not.toBeInTheDocument();fireEvent.click(screen.getByRole('button',{name:'Copy WhatsApp message'}));await waitFor(()=>expect(navigator.clipboard.writeText).toHaveBeenLastCalledWith('MRR-146_LIVER_Jan.Novák\nhttps://review.example.invalid/mrr-146/new-secret'));});

// PPVC-1114
it('shows a popup naming the retreat WhatsApp group to paste into, when the request has a populated retreat', async () => {
  const withRetreat = { ...row, retreatId: { _id: 'ret1', name: 'Jablonné nad Orlicí', code: 'JNO-11-06-26' } };
  render(<MedicalReviewShareMessage request={withRetreat} url={url} />);
  fireEvent.click(screen.getByRole('button', { name: 'Copy WhatsApp message' }));
  const popup = await screen.findByRole('status');
  expect(popup).toHaveTextContent('Paste into the WhatsApp group for retreat #JNO-11-06-26.');
  expect(popup).toHaveTextContent('This does not mark it sent.');
});

it('falls back to a generic confirmation when no retreat code is available, with no duplicated reminder text', async () => {
  const noRetreatCode = { ...row, retreatId: { _id: 'ret1', name: 'Jablonné nad Orlicí' } };
  render(<MedicalReviewShareMessage request={noRetreatCode} url={url} />);
  fireEvent.click(screen.getByRole('button', { name: 'Copy WhatsApp message' }));
  const popup = await screen.findByRole('status');
  expect(popup).toHaveTextContent('Jablonné nad Orlicí');
});

it('falls back to the generic message (no duplicated reminder) when the request has no retreat at all', async () => {
  render(<MedicalReviewShareMessage request={row} url={url} />);
  fireEvent.click(screen.getByRole('button', { name: 'Copy WhatsApp message' }));
  const popup = await screen.findByRole('status');
  expect(popup.textContent).toBe('Copied! WhatsApp message copied. This does not mark it sent.');
});

it('auto-dismisses the popup after its timeout', async () => {
  jest.useFakeTimers();
  const withRetreat = { ...row, retreatId: { _id: 'ret1', code: 'JNO-11-06-26' } };
  render(<MedicalReviewShareMessage request={withRetreat} url={url} />);
  fireEvent.click(screen.getByRole('button', { name: 'Copy WhatsApp message' }));
  await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalled());
  await screen.findByRole('status');
  act(() => { jest.advanceTimersByTime(6000); });
  await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
  jest.useRealTimers();
});

it('does not show the retreat popup for the raw "Copy link" action, only its own existing notice', async () => {
  const withRetreat = { ...row, retreatId: { _id: 'ret1', code: 'JNO-11-06-26' } };
  render(<MedicalReviewShareMessage request={withRetreat} url={url} />);
  fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
  const notice = await screen.findByRole('status');
  expect(notice).toHaveTextContent('Link copied. This does not mark it sent.');
  expect(notice).not.toHaveTextContent('WhatsApp group');
});
