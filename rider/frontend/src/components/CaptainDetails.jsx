import React, { useContext } from 'react';
import { CaptainDataContext } from '../context/CapatainContext';

const CaptainDetails = ({ stats }) => {
  const { captain } = useContext(CaptainDataContext);
  const name = captain?.fullname
    ? `${captain.fullname.firstname || ''} ${captain.fullname.lastname || ''}`.trim()
    : '';
  const initials = captain?.fullname?.firstname?.[0]?.toUpperCase() || 'C';

  return (
    <div>
      <div className='flex items-center justify-between'>
        <div className='flex items-center justify-start gap-3'>
          <div className='h-10 w-10 rounded-full bg-white/10 text-white font-bold flex items-center justify-center'>
            {initials}
          </div>
          <h4 className='text-lg font-medium capitalize'>{name}</h4>
        </div>
        <div>
          <h4 className='text-xl font-semibold'>₹{Number(stats?.todayEarnings || 0).toLocaleString('en-IN')}</h4>
          <p className='text-sm text-gray-400'>Earned</p>
        </div>
      </div>
      <div className='flex p-3 mt-8 bg-white/5 border border-white/10 rounded-xl justify-center gap-5 items-start'>
        <div className='text-center'>
          <i className='text-3xl mb-2 font-thin ri-timer-2-line text-white'></i>
          <h5 className='text-lg font-medium text-white'>{stats?.rating || '—'}</h5>
          <p className='text-sm text-gray-400'>Rating</p>
        </div>
        <div className='text-center'>
          <i className='text-3xl mb-2 font-thin ri-speed-up-line text-white'></i>
          <h5 className='text-lg font-medium text-white'>{stats?.totalKm ?? 0} km</h5>
          <p className='text-sm text-gray-400'>Distance</p>
        </div>
        <div className='text-center'>
          <i className='text-3xl mb-2 font-thin ri-booklet-line text-white'></i>
          <h5 className='text-lg font-medium text-white'>{captain?.trips ?? stats?.completedCount ?? 0}</h5>
          <p className='text-sm text-gray-400'>Trips Done</p>
        </div>
      </div>
    </div>
  );
};

export default CaptainDetails;
