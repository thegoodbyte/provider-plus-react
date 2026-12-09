import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import CeremonyNumberingPanel from './CeremonyNumberingPanel';
import { ceremoniesApi } from '../services/api';
import { useAuth } from '../context/AuthContext';
jest.mock('../services/api',()=>({ceremoniesApi:{numberingState:jest.fn(),previewNumbers:jest.fn(),applyNumbers:jest.fn(),resumeNumbering:jest.fn()}}));
jest.mock('../context/AuthContext',()=>({useAuth:jest.fn()}));
const rows:any[]=[{_id:'one',date:'2026-10-12',ceremonyNumber:10}];
beforeEach(()=>{jest.clearAllMocks();(useAuth as jest.Mock).mockReturnValue({user:{role:'admin'}});(ceremoniesApi.numberingState as jest.Mock).mockResolvedValue({data:{pending:null}})});
test('requires preview, changing a number invalidates it and applying uses its snapshot/key',async()=>{
 (ceremoniesApi.previewNumbers as jest.Mock).mockResolvedValue({data:{snapshotHash:'snapshot',rows:[{id:'one',date:'2026-10-12',oldNumber:10,newNumber:12}]}});(ceremoniesApi.applyNumbers as jest.Mock).mockResolvedValue({});const reload=jest.fn();render(<CeremonyNumberingPanel ceremonies={rows} onReload={reload} onBusyChange={jest.fn()}/>);
 fireEvent.click(screen.getByRole('button',{name:'Reassign ceremony numbers'}));fireEvent.change(screen.getByLabelText('First ceremony to renumber'),{target:{value:'one'}});expect(screen.queryByRole('button',{name:'Apply these numbering changes'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Preview numbering changes'}));await screen.findByRole('button',{name:'Apply these numbering changes'});fireEvent.change(screen.getByLabelText('Starting ceremony number'),{target:{value:'12'}});expect(screen.queryByRole('button',{name:'Apply these numbering changes'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Preview numbering changes'}));fireEvent.click(await screen.findByRole('button',{name:'Apply these numbering changes'}));await waitFor(()=>expect(reload).toHaveBeenCalledTimes(1));expect(ceremoniesApi.applyNumbers).toHaveBeenCalledWith({fromId:'one',startNumber:12,snapshotHash:'snapshot',operationId:expect.any(String)});
});
test('pending operation is visible and resumes the same key before reloading',async()=>{
 (ceremoniesApi.numberingState as jest.Mock).mockResolvedValueOnce({data:{pending:{id:'pending-operation',error:'Interrupted'}}}).mockResolvedValue({data:{pending:null}});(ceremoniesApi.resumeNumbering as jest.Mock).mockResolvedValue({});const busy=jest.fn(),reload=jest.fn();render(<CeremonyNumberingPanel ceremonies={rows} onReload={reload} onBusyChange={busy}/>);fireEvent.click(await screen.findByRole('button',{name:'Resume ceremony operation'}));await waitFor(()=>expect(reload).toHaveBeenCalled());expect(ceremoniesApi.resumeNumbering).toHaveBeenCalledWith('pending-operation');expect(busy).toHaveBeenCalledWith(true);expect(busy).toHaveBeenLastCalledWith(false);
});
test('non-admin users are not offered numbering operations',()=>{(useAuth as jest.Mock).mockReturnValue({user:{role:'medical_staff'}});render(<CeremonyNumberingPanel ceremonies={rows} onReload={jest.fn()} onBusyChange={jest.fn()}/>);expect(screen.queryByRole('region')).toBeNull();expect(ceremoniesApi.numberingState).not.toHaveBeenCalled()});
