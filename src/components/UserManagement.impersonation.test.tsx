import React from 'react';
import {render,screen} from '@testing-library/react';
import UserManagement from './UserManagement';
import {usersApi} from '../services/usersApi';
let mockUser:any;
jest.mock('../context/AuthContext',()=>({useAuth:()=>({user:mockUser,startUserImpersonation:jest.fn()})}));
jest.mock('../services/usersApi',()=>({usersApi:{getAll:jest.fn()}}));
beforeEach(()=>{
  mockUser={_id:'owner',role:'admin'};
  (usersApi.getAll as jest.Mock).mockResolvedValue({data:[
    {_id:'owner',email:'owner@example.invalid',role:'admin',isActive:true},
    {_id:'partner',email:'partner@example.invalid',firstName:'Partner',lastName:'Admin',role:'admin',isActive:true},
    {_id:'inactive',email:'inactive@example.invalid',role:'admin',isActive:false},
    {_id:'worker',email:'worker@example.invalid',role:'user',isActive:true},
  ]});
});
it('offers login-as for other active admins and existing ordinary users, excluding self and inactive targets',async()=>{
  render(<UserManagement/>);await screen.findByText('partner@example.invalid');
  expect(screen.getByRole('button',{name:'Login as Partner Admin'})).toBeVisible();
  expect(screen.getByRole('button',{name:'Login as worker@example.invalid'})).toBeVisible();
  expect(screen.queryByRole('button',{name:'Login as owner@example.invalid'})).toBeNull();
  expect(screen.queryByRole('button',{name:'Login as inactive@example.invalid'})).toBeNull();
});
it('offers no nested login-as action while impersonating an admin',async()=>{
  mockUser={id:'partner',role:'admin',impersonatedBy:'owner',originalRole:'admin'};
  render(<UserManagement/>);await screen.findByText('partner@example.invalid');
  expect(screen.queryAllByRole('button',{name:/^Login as/})).toHaveLength(0);
});
