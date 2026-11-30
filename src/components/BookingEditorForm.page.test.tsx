import React from 'react';
import {render,screen,fireEvent,waitFor,within,act} from '@testing-library/react';
import BookingEditorForm from './BookingEditorForm';
import {bookingsApi,clientsApi,ceremoniesApi,paymentRequestsApi} from '../services/api';
import {roomInventoryApi} from '../services/roomInventoryApi';
jest.mock('../services/authService',()=>({authService:{getUser:()=>({role:'staff'})}}));
jest.mock('../services/api',()=>({referralsApi:{getAll:jest.fn()},retreatsApi:{getAll:jest.fn()},bookingsApi:{getNextBookingNumber:jest.fn(),isBookingNumberAvailable:jest.fn(),create:jest.fn(),update:jest.fn()},clientsApi:{getBookingOptions:jest.fn()},ceremoniesApi:{getByRetreat:jest.fn()},paymentRequestsApi:{getOne:jest.fn(),getAllFresh:jest.fn()}}));
jest.mock('../services/roomInventoryApi',()=>({roomInventoryApi:{view:jest.fn(),options:jest.fn(),preference:jest.fn()}}));
const retreat:any={_id:'r',name:'Synthetic retreat',code:'SYN-2027',type:'regular',startDate:'2027-01-26',endDate:'2027-02-02',startTime:'18:00',endTime:'09:00'};
const client:any={_id:'c',display_id:1356,firstName:'Synthetic',lastName:'Guest'};
beforeEach(()=>{jest.resetAllMocks();(clientsApi.getBookingOptions as jest.Mock).mockResolvedValue({data:[client]});(bookingsApi.getNextBookingNumber as jest.Mock).mockResolvedValue({data:9500});(bookingsApi.isBookingNumberAvailable as jest.Mock).mockResolvedValue({data:{available:true}});(bookingsApi.create as jest.Mock).mockResolvedValue({data:{_id:'new'}});(bookingsApi.update as jest.Mock).mockResolvedValue({data:{}});(ceremoniesApi.getByRetreat as jest.Mock).mockResolvedValue({data:[]});(paymentRequestsApi.getAllFresh as jest.Mock).mockResolvedValue({data:[]});(roomInventoryApi.options as jest.Mock).mockResolvedValue({data:['shared','private','private_ensuite'].map(key=>({key,active:true,occupancy:key==='shared'?'shared':'private',legacyRoomType:key,labels:{en:key==='shared'?'Shared room':key==='private'?'Private room':'Private ensuite'}}))});(roomInventoryApi.preference as jest.Mock).mockResolvedValue({data:null});(roomInventoryApi.view as jest.Mock).mockResolvedValue({data:null});});
it('shows selected identity, required native cards and calendar dates without treating query seed funds as paid or confirming implicitly',async()=>{
 const {container}=render(<BookingEditorForm presentation="page" mode="create" initialRetreats={[retreat]} initialBookingData={{clientId:'c',retreatId:'r',totalAmount:11000,currency:'PLN',amountPaid:1500,status:undefined}} onCancel={jest.fn()} onSaved={jest.fn()}/>);
 await screen.findByText('Client #1356');const room=await screen.findByRole('radio',{name:/^Shared room/});expect(room).not.toBeChecked();expect(room).toBeRequired();expect(screen.getByRole('radio',{name:'Pending',exact:true})).toBeChecked();
 const summary=screen.getByRole('complementary',{name:'Booking summary'});expect(within(summary).getByText('0 PLN')).toBeInTheDocument();expect(within(summary).getAllByText('11,000 PLN')).toHaveLength(2);expect(screen.getByText('7 nights')).toBeInTheDocument();
 fireEvent.submit(container.querySelector('form')!);await screen.findByText('Choose a Shared or Private room type before saving.');expect(bookingsApi.create).not.toHaveBeenCalled();fireEvent.click(room);fireEvent.submit(container.querySelector('form')!);await waitFor(()=>expect(bookingsApi.create).toHaveBeenCalled());const payload=(bookingsApi.create as jest.Mock).mock.calls[0][0];expect(payload).toMatchObject({clientId:'c',retreatId:'r',roomType:'shared',totalAmount:11000,status:'pending'});expect(payload).not.toHaveProperty('amountPaid');
});
it('reveals date edits, preserves retreat reschedule protection and blocks invalid date order',async()=>{
 const booking:any={_id:'b',bookingNumber:9501,clientId:'c',retreatId:'r',currency:'PLN',totalAmount:11000,amountPaid:1000,status:'confirmed',roomType:'private',checkInDate:'2027-01-26T18:00:00',checkOutDate:'2027-02-02T09:00:00'};
 const {container}=render(<BookingEditorForm presentation="page" mode="edit" bookingId="b" initialBooking={booking} initialRetreats={[retreat]} onCancel={jest.fn()} onSaved={jest.fn()}/>);await screen.findByText('Client #1356');expect(screen.queryByRole('button',{name:'Change retreat'})).not.toBeInTheDocument();expect(screen.getByText('Reschedule booking')).toBeInTheDocument();fireEvent.click(screen.getByRole('button',{name:'Change dates'}));expect(screen.getByRole('button',{name:'Change dates'})).toHaveAttribute('aria-expanded','true');fireEvent.change(screen.getByLabelText('Departure'),{target:{value:'2027-01-25T09:00'}});fireEvent.submit(container.querySelector('form')!);await screen.findByText('Check-out must be after check-in.');expect(bookingsApi.update).not.toHaveBeenCalled();
});
it('unlinks the primary request while retaining existing agreed price and ledger-paid amount',async()=>{
 (paymentRequestsApi.getOne as jest.Mock).mockResolvedValue({data:{_id:'pr',display_id:1468,currency:'PLN',requestedAmount:1500,lineItems:[{description:'Synthetic deposit',amount:1500}]}});
 const booking:any={_id:'b',bookingNumber:9501,clientId:'c',retreatId:'r',paymentRequestId:'pr',currency:'PLN',totalAmount:11000,amountPaid:500,status:'confirmed',roomType:'shared',financialSummary:{contractVersion:1,sourceState:'ledger',netPaid:1000,state:'partial'}};
 const {container}=render(<BookingEditorForm presentation="page" mode="edit" bookingId="b" initialBooking={booking} initialRetreats={[retreat]} onCancel={jest.fn()} onSaved={jest.fn()}/>);fireEvent.click(await screen.findByRole('button',{name:'Unlink',exact:true}));fireEvent.submit(container.querySelector('form')!);await waitFor(()=>expect(bookingsApi.update).toHaveBeenCalledWith('b',expect.objectContaining({paymentRequestId:null,totalAmount:11000,currency:'PLN',roomType:'shared'})));expect(within(screen.getByRole('complementary',{name:'Booking summary'})).getByText('1,000 PLN')).toBeInTheDocument();
});

it('applies defaults when the add-page URL provides optional fields as undefined',async()=>{
 render(<BookingEditorForm presentation="page" mode="create" initialRetreats={[retreat]} initialBookingData={{clientId:undefined,retreatId:undefined,totalAmount:undefined,amountPaid:undefined,status:undefined,currency:undefined}} onCancel={jest.fn()} onSaved={jest.fn()}/>);
 await screen.findByPlaceholderText('Search and select a client...');expect(screen.getByRole('radio',{name:'Pending',exact:true})).toBeChecked();expect(within(screen.getByRole('complementary',{name:'Booking summary'})).getAllByText('0 EUR')).toHaveLength(3);
});

it('keeps other event types available and clears an incompatible retreat through the existing type rule',async()=>{
 render(<BookingEditorForm presentation="page" mode="create" initialRetreats={[retreat]} initialBookingData={{clientId:'c',retreatId:'r'}} onCancel={jest.fn()} onSaved={jest.fn()}/>);
 await screen.findByText('Client #1356');fireEvent.click(screen.getByText('Other booking types'));fireEvent.click(await screen.findByRole('radio',{name:'Workshop',exact:true}));expect(await screen.findByPlaceholderText('Search and select a bwiti workshop...')).toHaveValue('');
});

it('switches to booster without preselecting a ceremony or losing the selected retreat',async()=>{
 render(<BookingEditorForm presentation="page" mode="create" initialRetreats={[retreat]} initialBookingData={{clientId:'c',retreatId:'r'}} onCancel={jest.fn()} onSaved={jest.fn()}/>);
 await screen.findByText('Client #1356');
 fireEvent.click(screen.getByRole('radio',{name:/^Booster/}));
 expect(screen.getByRole('radio',{name:/^Booster/})).toBeChecked();
 expect(screen.getByRole('combobox',{name:'Ceremony attending'})).toHaveValue('');
 expect(screen.getByRole('button',{name:'Change retreat'})).toBeInTheDocument();
});

it('allows only one write while a save is pending, then permits a retry after failure',async()=>{
 let rejectSave!:(error:Error)=>void;
 (bookingsApi.create as jest.Mock).mockImplementationOnce(()=>new Promise((_,reject)=>{rejectSave=reject;}));
 const {container}=render(<BookingEditorForm presentation="page" mode="create" initialRetreats={[retreat]} initialBookingData={{clientId:'c',retreatId:'r',roomType:'shared',accommodationKey:'shared'}} onCancel={jest.fn()} onSaved={jest.fn()}/>);
 await screen.findByText('Client #1356');
 fireEvent.submit(container.querySelector('form')!);
 await waitFor(()=>expect(bookingsApi.create).toHaveBeenCalledTimes(1));
 fireEvent.submit(container.querySelector('form')!);
 expect(bookingsApi.create).toHaveBeenCalledTimes(1);
 expect(screen.getAllByRole('button',{name:'Saving…'})).toHaveLength(2);
 await act(async()=>rejectSave(new Error('Synthetic save failure')));
 await screen.findByText('Error creating booking.');
 fireEvent.submit(container.querySelector('form')!);
 await waitFor(()=>expect(bookingsApi.create).toHaveBeenCalledTimes(2));
});
