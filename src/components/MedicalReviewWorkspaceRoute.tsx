import React from 'react';
import {useLocation} from 'react-router-dom';
import {useAuth} from '../context/AuthContext';
import MedicalReviewAdminWorkspace from './MedicalReviewAdminWorkspace';
import MedicalReviewRequestsGrid from './MedicalReviewRequestsGrid';
import MedicalReviewRequestsPage from './MedicalReviewRequestsPage';
export default function MedicalReviewWorkspaceRoute({detail=false}:{detail?:boolean}){
 const {user}=useAuth(),location=useLocation();
 if(user?.role==='admin'&&new URLSearchParams(location.search).get('view')!=='tools')return <MedicalReviewAdminWorkspace/>;
 return detail?<MedicalReviewRequestsPage/>:<MedicalReviewRequestsGrid/>;
}
